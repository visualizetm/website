# Component kit (`src/ui/`)

Every screen from Prompt 4 on is assembled from these. One component per
file, default export, CSS-in-JSX in the same file, every value read from the
`--v-` tokens (`docs/TOKENS.md`), every label and tone from
`src/shared/semantics.js`. Screens import from one path:

```js
import { Card, StatCard, Pill, Button, Sheet, useToast, Stagger, useDelayedLoading } from '../ui';
```

`uiStyles` (tokens + every component stylesheet) is injected once by each
app shell: `<style>{uiStyles}</style>` inside the `.lay-root` element.
Overlays (Sheet, Modal, Popover, Toast) portal into `.lay-root` so they
inherit the tokens. The toast host is one polite live region that stays
mounted; the shell's offline banner is the other.

Rules the kit keeps for you: every interactive element is at least
`--v-tap` (44px) on both axes, shows a `--v-border-focus` ring on
`:focus-visible`, works with keyboard, and animates with `--v-dur-*` and
`--v-ease-*` only (all durations are 0ms under `prefers-reduced-motion`).
No em dashes in copy.

`icon` props accept either an Untitled UI component or an icon name string
from semantics (`'Phone'`, `'Zap'`, `'CalendarCheck01'`); see
`src/ui/icons.jsx` for the map (what the client app draws first is in
`src/ui/Icon.jsx`; the CRM and the Call Room add the rest before they draw).

---

## Layout

### PageShell, ScrollArea, StickyFooterBar
Unchanged from LAYOUT.md (moved from `src/components/AdminLayout.jsx`).
`PageShell` wraps its children in an `ErrorBoundary` (`label` names the
region in the message). `ScrollArea` props: `wide`, `bare`, `contentClassName`;
a scroller whose only child is `aria-busy` stops scrolling until the data
lands. Per-page knobs: `--v-stack-gap`, `--v-scroll-extra`.
Use when: every page. Not when: never hand-roll a scroll container.

### Stack
`gap` (space step 1..12, default 4), `align` (`start|center|end|stretch`), `as`.
Use when: vertical rhythm between blocks. Not when: you need columns (Grid).

### Row
`gap` (default 3), `align` (`start|center|end|baseline|stretch`), `justify`
(`start|center|end|between`), `wrap`, `as`.
Use when: a toolbar, a meta line, side-by-side controls. Not when: the items
should reflow into a grid (use Grid).

### Grid
`minColumnWidth` (px, default 180), `columns` (fixed count), `gap`.
Auto-fits as many tracks as fit, each at least `minColumnWidth`. This is the
dashboard stat-card pattern.
Use when: cards or tiles of equal weight. Not when: a list (Stack of ListRow).

### Section
`title`, `description`, `action` (right slot), `gap`, `loading` (keeps the
description line as a skeleton so the header never shifts when the summary lands).
Renders the uppercase xs label, optional description, and an action slot.
Use when: grouping a block of a detail page. Not when: page titles (those are display type in the shell).

### Divider
`label`, `vertical`.

---

## Surfaces

### Card
`level` 1|2|3 (surface-1/2/3), `padding` (space step, 0 for none),
`interactive` (hover lift, press, focus ring; automatic when `onClick` is
given, renders a `<button>`), `glow` (status tone for the corner glow),
`header`, `footer`, `selected`, `as`.
`Card.Skeleton({ level, padding, lines, height })`.
Use when: any bounded surface. Not when: a list row (ListRow) or a stat (StatCard).

### StatCard
`icon`, `tone`, `value`, `label`, `trend {value, direction: up|down|flat, tone?}`, `onClick`.
`StatCard.Skeleton({ trend })` is the same box.
Use when: one number with a label. Not when: several numbers (Card with a Row).

### IconTile
`icon`, `tone`, `size` sm|md|lg (32/40/48), `glow`. `IconTile.Skeleton`.
Use when: a tinted icon square in lists and stats. Not when: a tappable control (IconButton).

### Pill
`id` (semantics id or tone name), `list` (which semantics list, when ids collide),
`label`, `tone`, `icon` (`false` to hide), `variant` soft|solid|outline,
`size` md|sm, `dot`. `Pill.Skeleton`.
Label, tone, and icon come from semantics automatically; explicit props win.
Use when: showing a status, priority, or stage. Not when: a selectable filter (Chip).

### Badge
`count`, `max` (default 99, renders `99+`), `dot`, `tone` (default won = brand red), `inline`.
Wrap a child to pin the badge on its corner: `<Badge count={3}><IconButton .../></Badge>`.
Hidden when count is 0.
Use when: unread and pending counts. Not when: a status (Pill).

### Avatar
`name` (initials, deterministic chart hue, alt text), `src`, `size`
xs|sm|md|lg|xl (24/32/40/56/72), `status` (tone for the corner dot).
`Avatar.Skeleton({ size })`; `initialsOf(name)` exported.
Use when: a lead, client, or person. Not when: a category icon (IconTile).


### LogoTile (Less Clutter, then the logo tiles job)

A client's logo in a rounded tile, or their initials: `<LogoTile src={logoOf(lead)} name={lead.business} size="sm|md|lg" fill hint="Add a logo" />`. Every tile is the same for every client, with a logo or without: the ground is `--v-surface-1` (so a file's own #121212 disappears into it), one plain border, one radius per size; only the logo changes. Never a light tile for one client. Sizes 40, 64 and 80px square; `fill` is a 4:3 tile as wide as its column with the 18px radius (`--v-radius-tile`).
The logo: whole, centered, with space on every side, at the size `logoFit(naturalWidth, naturalHeight, tileRatio)` gives it: every logo gets the area of a square 60% of the tile's height, at its own proportions, never over 76% of the width or 66% of the height, so a wide wordmark and a round badge carry the same weight. Never `object-fit: cover`.
The URL comes from `logoOf` (`src/lib/clientLogo.js`: the showcase logo, then the brand kit's dark one, then its light one, then the record's `brand.logoLink`, each through safeHref). The tile asks for `logoSrc(url)`: on Cloudinary the empty space trimmed off (`e_trim`), 480px wide at most, `f_auto,q_auto` (an SVG as `f_png`); any other host, and a link that already asks for a change, as it is.
States: loading (the quiet tile until the image has loaded; its size never depends on the logo, so nothing moves), loaded, failed (the trimmed file, then the original, then the initials), empty (the initials). The hint sits under the initials when given. Used by: the Clients grid on a phone (fill), the Clients table on a computer (md), the client record's header (lg on a phone, md), its profile card (md) and its Showcase card when there is no cover (sm), Home's Recent row (md), the Landing screen's logo strip (sm). `scripts/logo-tile-test.mjs` holds it.

### NoResults (CRM mobile revamp)

The list has rows and the search or the filters match none. `<NoResults noun="deals" query={q} filters={['Active']} onClear={...} />` says what was searched ("Nothing matches "zzqqxx"") or which filter ("No deals in Active"), and gives one Clear action (`data-state="no-results"`). Not the first time state: that is EmptyState (`data-state="empty"`).

### SwipeRow (CRM mobile revamp)

`<SwipeRow right={{ label, icon, tone, onCommit }} left={...} onHold={...} enabled>`: a row that follows the finger, arms past 88px and commits on release, reverts below; a long press (500ms) calls onHold and swallows the tap. Touch only, gives up when the touch turns vertical or starts on a sideways scroller. Every action it carries must also be in the row's menu. Used by `LeadSwipe`, `HoldRow` and the planner posts; `RowSheet` is the sheet a long press opens.


### HoldMenu (Less Clutter)

The long press menu, the phone's right click (guide 9.6 and 9.7). `<HoldMenu target={el} label="Sharpless Tree actions" items={[{ id, label, icon, danger, disabled, onSelect }]} onClose={...} />`. `target` is the pressed row (SwipeRow's `onHold` hands its element over); null closes. The page behind blurs and dims, a still copy of the row lifts at its own place (scale 1.03, the shadow token), and the actions show right under it, or above when the row sits low. A tap on an action runs it and closes; a tap outside, Escape or Back closes. A danger item is red and sits last. Every item must also be in the row's own menu: this is a shortcut, never the only way.
States: closed, open, an item disabled; reduced motion shows it without the lift. Used by: lead rows (Call, Text, Add to a list, Set a callback, Decline), client tiles and rows, project rows, doc rows, invoice rows, the planner board's cards (`HoldRow` wraps SwipeRow and HoldMenu for a row that only long presses).

### EmptyState
`icon`, `title`, `description` (one line), `action {label, onClick|href, icon}`,
`secondary {label, onClick|href}`, `size` md|sm. `role="status"`.
Copy rule: say what will appear here and how to make it happen. Never "No data".

### ErrorState
`title`, `description`, `onRetry`, `retryLabel` (default Try again), `retrying`, `details` (behind a disclosure). `role="alert"`.

### ErrorBoundary
`label` (what broke, for the message), `reload` (the button reloads the page
instead of resetting the boundary), `fallback(error, reset)`, `onError`.
Catches a render error below it, logs it through `src/shared/log.js` to
/api/admin/log, and shows ErrorState with Reload. PageShell mounts one per
screen region; AdminApp keys one per section; `src/shell/ShellCrash.jsx` is
the top level one (the login card outline with the message).
`useRetry(refetch)` returns `[retry, retrying]` for the Try again button.
Copy for every empty and error state lives in `src/shared/copy.js`
(`COPY.empty['screen.state']`, `COPY.error.<resource>`); screens never type it inline.

### ListRow
`leading`, `title`, `subtitle`, `meta`, `trailing`, `onClick`, `selected`,
`chevron`, `aria-label`. `ListRow.Skeleton({ leading, trailing })`.
Titles truncate on one line (`.lay-truncate`). Min height `--v-tap-lg`.
A row with `onClick` keeps one real button stretched over the row
(`.v-stretch`, named by `aria-label` or the string title); `leading` and
`trailing` sit above it (`.v-above`), so a Menu or a Button in `trailing`
never nests inside the row's button. Rows given a `role` (the command bar's
options) stay one element. The same two classes are the pattern for any card
that opens something (LeadCard, the Reviews card): the parent is
`position: relative`, the open button is `.v-stretch`, other controls are `.v-above`.
Use when: any list. Not when: a table with many columns (Table).

---

## Controls

### Button
`variant` primary|secondary|ghost|danger|icon, `size` md|lg, `loading`
(spinner replaces the label, width stays), `disabled`, `icon`, `iconEnd`,
`full`, `href` (renders `<a>`), `type` (default button).
Primary rests on `--v-red-hover` (white label 5.11:1), hovers to `--v-red`,
presses to `--v-red-highlight`. Use `aria-label` with `variant="icon"`.
Use when: an action. Not when: navigation between sections (a link styled as ghost is fine).


### Fab (Less Clutter)

The round red + beside the tab pill on a phone: `<Fab label="New client" icon="Plus" onClick={...} />`, 64px (`--v-fab`), forwardRef so a Menu can use it as its trigger. The shell draws it through `src/shell/QuickAdd.jsx` (the one quick add component), and what it does follows the tab: a short menu on Home, Add a lead on Pipeline, New client on Clients, the task composer on Today, the one thing a list makes elsewhere (New quote, New doc, New order, New project).
States: rest, pressed, focus ring, disabled; it hides with the pill on a focused screen. Not when: a page's own primary action that belongs in its content (a form's Save).

### CollapsiblePane (the nav revamp)
`id` (the storage key suffix, one per screen), `label`, `rail [{ id, name, selected, onOpen }]`, `head` (above the list when expanded), `className`, children (the list). The list pane of a list plus detail screen with one shared collapse: expanded it holds the list; collapsed it is a rail of avatars (initials, the name in a tooltip and the accessible name, the active one ringed, 44px targets) with the expand button on top. The state is remembered per screen in localStorage (try/catch, blocked storage only forgets), independent of the sidebar; both collapsed give the detail the full width. On a phone the pane is the whole list screen, so the toggle and the rail do not render. `data-pane` and `data-collapsed` on the aside for the audits.
Use when: a list beside a record (Clients, Leads, Deals, Triage, the task queue). Not when: a list with no detail beside it.

### WorkspaceSwitcher (the nav revamp)
`options [{ id, label, icon }]`, `value`, `onChange(id)`, `collapsed`, `label`. The sidebar's Pipeline or Clients choice as one segmented control (radio semantics, arrow keys move, 44px targets); collapsed to the rail it is the same options stacked as icon buttons with tooltips. `data-ws` on each option for the audits.
Use when: the sidebar's workspaces. Not when: views of one list (SegmentedControl).

### OverviewStrip (the nav revamp)
`meetings { count, next }`, `dueToday`, `overdue`, `onMeetings`, `onToday`, `onOverdue`, `compact`, `loading`. Three chips on one line, each a 44px button around a 36px pill: meetings in the next 7 days with the next one's day and time, tasks due today, overdue (red only above zero). `compact` drops the labels to icons plus counts. The shell computes the numbers once (the Calendar's events, nextUpItems) and renders the strip in the desktop top bar and hands `shell.overviewStrip(compact)` to the phone Home. `data-ov` on each chip for the audits.

### FunnelBar (the nav revamp)
`steps [{ id, label, n, onClick }]`, `label`. The pipeline as one bar: a segment per step sized by its count (never under a readable minimum) with the count, the label and the conversion from the step before written on it. The bar is decorative to a screen reader; a visually hidden table carries the same numbers, and a row of 44px pill buttons under the bar opens the steps that have a screen. Tokens only: the red for the first step, neutrals after it. The Pipeline dashboard draws it from `pipelineFunnel()` plus the triage and deal counts.

### BarChart, LineChart, DonutChart (the nav revamp)
`data [{ label, value }]`, `format`, `label` (the table caption), `height`, `tone` (a chart token, `--v-chart-1` by default). Small SVG charts, tokens only, every value written on the chart (a bar's value, the line's last point, the donut's total and a named row per slice), the labels thinned past eight points so 320 stays readable. The SVG is decorative to a screen reader; a visually hidden table carries the same numbers. Chart colours are the `--v-chart-*` tokens (3:1 against every layer, docs/TOKENS.md). The Analytics home draws them from /api/admin/analytics; a skeleton stands in while it loads and an EmptyState says what would fill each one.

### QrCode (review links)
`value`, `size` (CSS pixels a side, 160 by default), `icon` (the Aperture mark on a paper panel in the middle, on by default), `label`, `downloadName`. A QR code painted on a canvas from src/lib/qr.js (byte mode, versions 1 to 10, no library), Visualize ink on paper in every theme (`--v-qr-ink`, `--v-qr-paper`), with Download PNG under it. With the icon the code is error correction level H and the panel is 22 percent of the side, which scripts/qr-test.mjs decodes with an independent reader down to 160px; without it the code is level M. The Reviews card draws the client's review link with it.

### Portal card and PortalSheet (client portal)

The Portal workspace card (src/components/record/WorkspaceCards.jsx, full
width under the four like Docs) reads `portalStatus` from src/lib/workspace.js
and opens `PortalSheet` (src/components/record/PortalSheet.jsx), a tall
Sheet built from the kit: QrCode for the link, SegmentedControl for the
template and for each card's Off, On, Auto (the module's Auto rule in a
line under it), Toggle plus Input for the PIN, InlineEdit for the hours and
each document's label and link, Menu for a document row's moves, kind and
Remove (toast.undo brings it back), and the add row of Input, Input, Select
and Button. Every control sends one small portal patch from src/lib/portal.js
through rec.patch; the server merges it. Read only hides the controls and
shows the values. The public page (src/pages/Portal.jsx) is not kit: it is
the planner's flat client shell on the marketing token set, one drawing per
module id in its CARD map.

### The client planner's pieces (Planner Less Clutter)
Not kit: the client planner draws with its own parts (src/components/planner/parts.jsx: Layer, Sheet with an optional `confirm` for a
send in the head, TopBar with `close` and `center`, TabBar with three tabs and `onAdd` for the round +) on the --v-* tokens.
`ApprovedCard({ item, client, today, left, onNext, toast, preview })` (src/components/planner/Review.jsx): the screen after an approve answered
ok; how it goes out, Caption and Hashtags each with Copy, Save n through `saveMany`/`saveMedia`, Next post or Done; an ad gets its date
row and Next only; in Rob's preview there is no Save. States: a post, a carousel, an ad, the preview.
`IdeaSheet({ onSend, onClose })` (src/components/planner/Ideas.jsx): one box, Add photos, Post or Video, the send in the head; refuses an
empty idea on the page. `ChangeSheet({ onClose, onSend, slideLine })`: the four reason rows, the picture row naming the slide on view.
Rob's side: `PostOverview` inside PostSheet (`asPage` on a phone): the status line, the sideways picture row, a ListRow per step, each
step a kit Sheet, and Send to <first name> for approval (`who`, `onSend`).

### PageHeader (the nav revamp)
`crumbs [{ id, label, onClick }]`, `title`, `onBack`, `actions`, children (the centre). The one header shape: the breadcrumb (the workspace, then the page; the workspace crumb opens its dashboard), the title, Back when the history entry has one, the actions on the right. The shell's top bar renders it for every screen from useTopBar, so a screen never draws its own.

### IconButton
`icon`, `label` (required: accessible name and tooltip), `variant`
ghost|secondary|primary|danger, `size` md|lg, `active`, `badge`, `tooltip` (default true).

### Chip and ChipGroup
`Chip`: `label`, `count`, `selected`, `icon`, `onClick`, `disabled` (`aria-pressed`).
`ChipGroup`: `options [{id,label,count,icon}]`, `value` (Set for multi, id for
single), `onChange`, `multi` (default true), `allWhenEmpty` (default true:
nothing selected means all, and an "All" hint renders), `label`.
Use when: filters and the session builder. Not when: a single choice with a
visible current state (SegmentedControl).

### FieldShell, Input, Textarea, Select
Shared shell: `label`, `hint`, `error` (replaces hint, danger border,
`aria-invalid`, `role=alert`), `leading`, `trailing`, `required`, `disabled`.
`Input` passes everything else to `<input>`: `type`, `inputMode` (`tel` for
phone fields), `placeholder`, `value/onChange`, `autoComplete`.
`Textarea`: `rows`. `Select`: `options [{id,label,disabled}]` or `<option>`
children, `placeholder`. Height `--v-control-h`; focus ring on the shell.
Use when: any form field. Not when: a single value edited in place (InlineEdit).

### InlineEdit
`value`, `onSave(next) => Promise<boolean>|boolean` or `patch {url, id, key}`
(uses `patchWithRollback`), `onChange` (after a successful save), `format`,
`placeholder`, `label`, `type`, `inputMode`, `multiline`, `errorMessage`.
Tap to edit, Enter or blur saves (Cmd/Ctrl+Enter when multiline), Escape
cancels, spinner while saving, rolls back and shows an error toast on failure.
Use when: row-by-row edits on a detail page. Not when: several fields save together (a form in a Sheet).

### Toggle
`checked`, `onChange(next)`, `label`, `description`, `disabled`, `size` md|sm. `role="switch"`.
Use when: a setting that applies immediately. Not when: part of a form that submits (Checkbox).

### RoundCheck
`label` (required), `done`, `tone` neutral | danger, `onClick`. The round done control of a row on the home's Next up cards:
one `<button>` (`aria-disabled` once done, so it keeps focus and its label says Done) with a 44px tap target around a 26px ring; done is a filled `--v-red` circle with
a white check; danger tones the ring on an overdue row. A button rather than a Checkbox because the same control also opens
something (the Log outcome sheet on a call, the record on a rule action). Use when: a row has one primary "done" action and a
round control reads better than a square. Not when: a form field (use Checkbox).

### Checkbox
`checked`, `onChange(next)`, `label`, `indeterminate`, `disabled`.
The whole 44px row is the target.

### SegmentedControl
`options [{id,label,icon}]`, `value`, `onChange`, `size` md|sm, `full`, `label`.
Radio semantics, arrow keys move. Every option is a 44px target in both
sizes; `sm` only shrinks the label and padding.
Use when: two to four views of the same data (Kanban / Table, Week / Day).


### ListBar (Less Clutter)

The one row of controls above a list: `<ListBar segments={[{ id, label, count }]} value onChange filter={{ count, onOpen }} />`. A full width SegmentedControl of at most three views of the list, each with its count, and, when the list has more to narrow by, one Filter button that opens the list's FilterSheet. On a phone the button is the icon with the number of filters on as a badge (its label says "Filter, 2 on"); on a computer it reads "Filter, 2". `ListBar.Skeleton` (with `filter` when the list has one) holds its place while the list loads.
States: a view chosen; no view chosen (a search looks across the views, so the segment shows none and its first option keeps the Tab stop); filters on; no Filter button. Replaces every chip wall. Used by: Quotes, Invoices, Drafts, Projects, Concepts, Print orders, Reviews, Submissions, Docs, Clients.

### FilterBar (the desktop job)

The bar of totals above a list where every total is a filter: `<FilterBar label="Clients by where they stand" items={[{ id, label, value, note, tone }]} value={id | null} onChange={(id | null) => ...} />`. Two to five boxes, each one button with a thin colour along its top (`--v-status-<tone>-solid`), its name, its number and one short line. A tap keeps only what that box counts, a tap on the one that is on clears it. It takes the place of the page's ListBar segment, never sits beside one; the older filters stay behind one Filter button. On a computer the boxes share a row, on a phone they sit two across and an odd last one takes the row.
States: none on; one on (outlined, a check, `aria-pressed`, so the colour is never the only sign); a note missing (its line keeps its place); loading (`FilterBar.Skeleton`, `count`). Used by: Clients, Invoices, Quotes.

### StageBar (the desktop job)

Where a job stands: `<StageBar n={4} of={5} text="Build, step 4 of 5" tone="progress" />`, a bar cut into its steps (done, now, to come) with the words under it. `jobOf(lead, projects)` (src/lib/clientStanding.js) gives the three. `quiet` draws the bar alone, named for a screen reader, where the row already says the words.
States: a step, the last step, loading (`StageBar.Skeleton`). Used by: Clients, the quick look, Home's Jobs moving, Projects.

### QuickLook (the desktop job)

The picked row beside its list: `<div className="v-split"><ScrollArea wide>the list</ScrollArea><QuickLook open={!!id} id={id} onClose={close} label="Quick look: Sharpless Tree">...</QuickLook></div>`, with `const { id, look, close } = useLook()` from `src/shell/nav-history.js`, which holds the row in the URL (`?look=<id>`): Back, the browser's Back and Escape close it first, picking another row replaces it, a reload keeps it, and the top bar shows no extra Back for it. The list makes room, it is never covered.
The quick look is `--v-quick-w` (384px) beside the list from 1280px, a drawer from 768 to 1279 and a bottom sheet on a phone. `pane` is the working half of a list and detail page: beside the list from 1024px, taking the room the list leaves (`--v-pane-list`, 400px unless the page sets it), and nothing at all under 1024, where those pages keep their phone layout.
States: closed, open, loading (`loading`, or `QuickLook.Skeleton`), switching rows (it starts at the top again), with a pinned `footer`. The quick look takes the focus when it opens and gives it back to the row; the pane never moves the focus. Reduce motion shows it in place. Used by: Clients; the pane by Triage, Docs, Drafts, Print orders, Reviews.

### Tabs
`tabs [{id,label,count,icon,pulse}]`, `value`, `onChange`, `label`. One
underline slides between tabs (`--v-dur-base`), scrolls sideways on narrow
screens, arrow keys move, the active tab scrolls into view; `pulse` plays one
booked tone pulse on that tab (a retainer just started).
Use when: sections of one record. Not when: switching views of a list (SegmentedControl).

### Table
`columns [{ id, label, render(row), sortable, defaultDir, width, align, always }]`,
`rows` (already sorted by the parent), `rowKey` (default `_id`), `selectable`,
`selected` (Set), `onSelect(nextSet)`, `sort {id, dir}` with `onSort`, `density`
md|sm, `onRowClick(row)`, `rowActions(row)` (a Menu in the trailing cell),
`storageKey` (persists hidden columns), `columnChooser` (default true),
`empty` slot, `rowClassName(row)`, `pageSize` (default 80: rows mount in
pages as the end scrolls into view, so 400 rows never mount at once; sort and
selection still cover every row). Sticky header, sticky first column on
horizontal scroll, header checkbox with indeterminate state, keyboard sort
(the header is a button), Enter opens a row. The first eight rows step in
`--v-stagger` apart on mount (`data-v-enter`); rows added later settle. `Table.Skeleton({ rows, cols,
density, selectable })` has the same header shape.
Use when: desktop data with many columns. Not when: mobile (render a Stack
of cards) or a short list (ListRow).

---

## Overlays and feedback

### Sheet
`open`, `onClose`, `title`, `description`, `footer`, `width` (desktop, default
420), `tall` (mobile: full height instead of fit-to-content), `label`.
Mobile: bottom sheet with drag handle, sized to content (max 100dvh minus
32px), swipe down on the handle or header to dismiss, bottom padding
`--v-inset-bottom`. Desktop (768px and up): right side panel. Focus trap,
scroll lock, Escape and backdrop close, `z: --v-z-sheet`, exit animation.
Use when: a detail, a form, a drawer (notifications, filters, More). Not when: a yes/no (ConfirmDialog).


`confirm={{ label, onClick, disabled }}` (Less Clutter) adds the check in the header and moves the X to the left: the guide's sheet is a title, an X and a check, with a search when it lists things.

### FilterSheet (Less Clutter)

The one place a list's filters live, built on Sheet: `<FilterSheet open onClose title="Filter" groups={[{ id, label, single, base, options: [{ id, label, count }] }]} value={{ [groupId]: id | ids }} onChange={(groupId, next) => ...} onClear resultCount noun="leads" />`. Each option is a 52px row with its count on the right and a check when chosen; a group is multi choice unless `single` (Sort, Show). A single group with a `base` (the option that means no filter, such as All) counts as one filter when it is off its base; Sort never counts (`filterCount(groups, value)`, `src/ui/filterCount.js`). The footer is Clear and "Show 12 leads" ("No leads match" at none); the sheet edits the list's own state as rows are tapped, so the check and the footer both just close it.
States: closed, open, an option chosen, nothing chosen (Clear disabled), a count of 0. Used by: Leads (Show, Status, Priority, Industry, Data, Sort), Triage (Source, Industry, Has phone), Deals (the quiet ones), the Today tab (the five task kinds), the Calendar (the kinds), and every list behind ListBar.

### Modal
`open`, `onClose`, `title`, `description`, `footer`, `size` sm|md|lg
(420/560/720), `danger`, `closeButton`, `label`. Same a11y rules, `z: --v-z-modal`.
Give the first field `data-autofocus` to focus it on open.
Use when: confirmations and short forms. Not when: long content (Sheet).

### ConfirmDialog and useConfirm
`ConfirmDialog`: `open`, `onClose`, `onConfirm` (may return a promise; the
button shows loading until it settles), `title`, `body`, `confirmLabel`,
`cancelLabel`, `danger`, `icon`.
`useConfirm()` returns `[confirm, element]`:
```js
const [confirm, confirmDialog] = useConfirm();
if (!(await confirm({ title: 'Delete Garcia Landscaping?', body: '...', danger: true, confirmLabel: 'Delete' }))) return;
// render {confirmDialog} anywhere in the component's tree
```
This replaced `ConfirmModal`, `ConfirmDelete`, and every `window.confirm` in the admin.

### Toast
Mount `<ToastProvider>` once (done in `AdminApp`). Then:
```js
const toast = useToast();
toast.success('Saved.');
toast.error('Could not save.', { description: 'Your change was undone.' });
toast.info('Enrichment runs tonight.');
toast.undo('Lead deleted.', () => restore(id), { seconds: 6 });   // countdown bar
const id = toast.show({ title, description, variant, duration, action: { label, onClick } });
toast.dismiss(id);
```
Stacked (max 4), bottom center above the tab bar on mobile, bottom right on
desktop, `z: --v-z-toast`. Hover pauses the timer. Errors use `role=alert`.

### Tooltip
`label`, `side` top|bottom, one focusable child. Desktop only (hover and
focus on fine pointers); on touch the child renders alone, so keep its `aria-label`.

### Popover
`open`, `onClose`, `anchorRef`, `align` start|end|stretch (stretch = anchor
width), `side` bottom|top (flips when there is no room), `width`, `trap`
(focus trap for menus; off for typeahead results), `z` (default
`--v-z-command`), `label`. Closes on Escape, outside pointer, ancestor scroll.
Use when: command bar results, small menus, pickers. Not when: content taller than a few rows (Sheet).

### Menu
`items [{id,label,icon,danger,disabled,onSelect} | 'divider']`, `trigger`
(default: a dots IconButton), `label`, `align`. `role=menu`, arrow keys,
Home/End, Enter, Escape.
Use when: the three-dot actions on a card or row.

---

## Loading and motion

### SkeletonBlock, SkeletonText, SkeletonCircle
`SkeletonBlock({ width, height, radius })`, `SkeletonText({ lines, width, lineHeight })`,
`SkeletonCircle({ size })`. One shared `v-shimmer` keyframe: diagonal
`--v-surface-3` highlight over `--v-surface-2`, duration `--v-dur-slow` x 4,
static under reduced motion. Every data component above exports a matching
`.Skeleton` shaped exactly like its loaded state.

### useDelayedLoading(isLoading, delay = 150)
False for the first 150ms of a load, then true. Every screen gates its
skeletons on this so fast responses never flash.
```js
const showSkeleton = useDelayedLoading(loading);
if (showSkeleton) return <Grid>{[1,2,3,4].map(i => <StatCard.Skeleton key={i} />)}</Grid>;
```

Every `*.Skeleton` and RecordSkeleton carries `aria-busy` and `aria-hidden`
(Prompt 15): the region announces busy, the shimmer blocks never reach the
accessibility tree, and a scroller whose only child is busy waits.

### Stagger
`cap` (default 8), `offset` (stagger steps to wait, for reading order across
columns), `as`, `className`, `style`. Wraps each child in a `.v-stagger-item`
that fades in and rises 8px, `--v-stagger` apart for the first `cap` children;
everything after arrives with the last. Plays once per mount, never on re-render. Give it the Grid or Stack class to keep the layout:
`<Stagger className="v-grid" style={{ gridTemplateColumns: ..., gap: ... }}>`.

### Reveal
`delay`, `as`. Single-element entrance.

### ProgressRing
`value` 0..100, `size` (64), `thickness` (6), `tone`, `label`, `children`
(center slot; default is the percentage). Animates on mount and on change.

### ProgressBar
`value`, `tone`, `size` md|sm, `label` (adds a label row with percentage), `indeterminate`.

### Spinner
`size`. Inline only, for button loading. Never full page (a full screen or panel waits on LogoSpinner).

### Logo
`variant` wordmark | icon | lockup | stacked, `tone` reversed | primary | auto, `width` or `height` (one of them), `decorative`, `clearSpace`.
Visualize's own logo (Brand v3), the only place it is drawn: a `role="img"` box that draws `public/brand/svg/visualize-*.svg` (not an inline copy,
so the pack's brand hexes stay out of the hex audit), sized by the artwork's ratio and never under the brand minimum (wordmark 96 px wide,
icon 24). Reversed on dark surfaces, primary on light, auto on the admin's own theme-following surfaces. No stroke, gradient, shadow
or filter. The public site imports `src/ui/Logo` by path (the index would pull the whole admin kit). docs/LOGO-ROLLOUT.md has the file map.

### LogoSpinner
`size` (56, never under 24), `tone`, `layout` inline | panel | screen | page. The loading screen: the whole Aperture icon turns, linear,
one turn per 1.1 s, the dot at the center; still with a slow opacity pulse under Reduce motion; `role="status"`, label "Loading". Use it
for a full screen or a full panel (each admin screen's Suspense fallback, the marketing Suspense fallback, the standalone client pages);
inside a button or a row keep `Spinner`. It carries its own `<style>` and the public site's parser painted splash is the same markup.

### RecordSkeleton
`cards` (default 3), `tabs`, `header` (default true). The shape of a record
detail while a deep link resolves: a header card (avatar, name, pills,
actions), an optional tab strip line, then content cards. Panels and Sheets use
it; `LeadDetail.Skeleton` draws its own shape (the header, the strip, the facts
and the tabs on a computer, the rows on a phone).

### Motion helpers (`src/ui/motion.js`)
`durationMs('--v-dur-base')` reads a duration token from `.lay-root` (0 under
reduced motion), `motionReduced()` says whether motion is off. Every JS timer
that has to outlast a transition (Sheet and Modal close, Collapsible settle,
Toast leave, Stagger settle, the call room pulse) reads these. The page level
crossfade lives in PageShell (`.lay-view` on the shell's content region,
`.lay-tabbody` for tab bodies inside a screen).

### Success moments
`.v-pulse-won` (Card styles) is the one shot ring and lift in the won tone;
Badge ticks (scale bounce) when its count grows; Checkbox marks pop; the
The call target ring (now under Stats on Next up) pulses red once when the target is hit.

### useOptimisticPatch
```js
const mutate = useOptimisticPatch();
await mutate({
  url: '/api/admin/call-leads', id: lead._id, set: { priority: 'hot' },
  apply: () => { const prev = lead.priority; setLead(l => ({ ...l, priority: 'hot' })); return () => setLead(l => ({ ...l, priority: prev })); },
  error: 'Could not update priority.', success: 'Marked hot.',
});
```
Wraps `patchWithRollback` from `src/shared/api.js`: apply locally, PATCH, roll
back with an error toast on failure. Resolves true or false.

### Other hooks
`useMediaQuery(query)` (+ `DESKTOP_QUERY`, `HOVER_QUERY`), `useFocusTrap(ref,
active, { onEscape })`, `useScrollLock(active)`, `useOnline()` (the shell's
offline banner; `apiFetch` refuses writes while offline and fires a toast).

---

## Proof

`/design` (Settings, Design system) renders every component in every variant,
state, and size, each skeleton beside its loaded state, a dashboard that
flips between skeleton and loaded to show the stagger entrance, toast
triggers, Sheet and Modal triggers, an InlineEdit wired to a save that fails
every third time, and the ProgressRing animating. `scripts/layout-audit.mjs`
walks it (with the Sheet and Modal open) at 320, 390, 430, 768, and 1280.

---

## The shell (`src/shell/`)

Built in Prompt 4 on top of the kit. Screens never import shell internals;
they use two things:

- `src/shell/nav.js`: the single list of destinations (id, label, icon, path,
  group, badge key, mobile tab, soon). Sidebar, tab bar, More screen, command
  bar "Jump to", and the top bar title all render from it.
- `useTopBar({ title, back })` from `src/shell/ShellContext.jsx`: a screen with
  an open detail sets the top bar title and back button while mounted; pass
  `null` to restore the nav label. `useShell()` exposes `go(navId)`,
  `openRecord(lead)`, `openCommand()`, `openNotifications()`, `newLead(preset)`,
  `newClient()`.

`AppShell` receives `counts` for the badges (`leads`, `calls`, `booked`,
`orders`, `submissions`, `calendar`), the call_leads list for the command bar and the
notifications drawer, the `projects` list (Prompt 10, for retainer bills and
payment plan markers), and callbacks for navigation, opening a record, quick
add, and sign out. `useShell()` also exposes `events`, `calendly`, `projects`, `packs` (Prompt 11, the concept packs), `newOrder()`, and (Prompt 12) `health` (the task health document) and `profile` with `setProfile`.
`src/shell/shortcuts.js` holds every keyboard shortcut (rendered by Settings); `src/shell/install.js` captures the PWA install prompt.
`src/shell/appearance.js` (Prompt 14) owns the theme mode and the Reduce motion switch (`useAppearance`, `setThemeMode`, `setReduceMotion`, the `vz_theme`, `vz_motion`, and `vz_boot` keys); `useShell()` exposes `appearance` and `saveAppearance(patch)`, which also writes the profile document.
`src/shell/bootFrame.js` is the skeleton frame index.html paints before the bundle (injected by the Vite plugin in vite.config.js) and `BootFrame.jsx` renders the same markup while the session check runs; its CSS is `src/shell/bootCss.js`, read by the build alone. `src/shell/trimStyles.js` takes the comments and indents out of every template named `...Styles`, `...Tokens` or `...CSS` as the site is built, so name a stylesheet that way and comment it freely. Screens receive `openId` (`{ id, n }`) and `createPreset`
(`{ preset, n }`) props from AdminApp when the shell asks them to open a
record or start a new one.

## Shared lead components (`src/components/`)

- `LeadCard` (Prompt 6, rebuilt in UI simplification part B): the one row for a lead, 64px, a level-1 card. Five laws sit at the top of the file: two lines (name and one pill, then one context line), one pill per row (the thing that decides what to do next on that screen), no avatar or social glyphs or scan dot or touched meta or progress bar, the row menu keeps every action, the checkbox only in select mode and the drag handle only inside a list. Props `lead`, `onOpen`, `selected`, `selectable`, `checked`, `onCheck`, `actions` (`leadMenuItems`), `dragging`, `handle`, and the shell props `pill`, `line`, `trailing` that ClientCard and the Deals cards use. Exports `leadMenuItems`, `leadContext` and `SOCIALS`. Styles ship in `uiStyles`.
- `Checklists` (kit build, Prompt 13): named task lists on Card, Checkbox, Input, IconButton. Props `lead`, `onPatch`.
- `LinkedSubmissions` (kit build, Prompt 13): linked and suggested site submissions on ListRow, Pill, Collapsible. Props `lead`, `submissions`, `onLinkSubmission`; exports `suggestFor`.
- `SocialLinks` (Prompt 13): only `SocialFields` remains (one kit Input per channel for LeadForm). The read view went with the old Clients screen.
- Login (AdminApp): a kit Card, Input, and Button; the wrong-password shake is a token timed animation on `.aa-login.is-shaking`, disabled under reduced motion.
- `LeadForm` (Prompt 7): the one create/edit form on kit fields, used by Leads and the Call Console. Props `lead`, `creating`, `onSave(values)`, `onCancel`, `onDelete(id)`.
- `LeadHistory` (Prompt 7): callLog and contactLog merged newest first with outcome pills. Props `lead`, `limit`. Export `leadHistoryStyles`.
- `LeadNotes` (Prompt 7): notes Textarea with InlineEdit semantics (save on blur or Cmd/Ctrl+Enter, rollback and toast on failure). Props `lead`, `onSave(id, notes)`, `rows`. Export `leadNotesStyles`.
- `LeadPlaybook` (Prompt 7): `ScriptSteps`, `Objections`, `CloseCards`, `IntelCards`, each taking `lead`. Export `playbookStyles`.
- `LeadDetail` (Prompt 8, client mode in Prompt 10, rebuilt in UI simplification part A): the one record. Six laws sit at the top of the file (one number one place, one way into a section, empty facts do not render, two pills, three header controls, one line empty states). It builds from `src/components/record`: `RecordHeader`, `NextActionStrip`, `FactsGrid` (with the Add a detail sheet), and one section component each; `SECTIONS_BY_MODE` lists lead (Playbook, Notes, History, Details), deal (Checkpoints, Meeting, Pricing, Money, Playbook, Notes, History, Details) and client (Project, Money, Files, Retainer, Notes, History, Details). A computer shows one 860px column with kit Tabs and the facts under the header; a phone shows a stack of rows that open one at a time (`SectionRows`). Pass `client={{ projects, onCreateProject, onPatchProject }}` for client mode; `intent={{ kind, n }}` opens a section on arrival. `checkpointAction` (record/checkpointAction.js) is the one rule the header primary, the outcome bar and the Checkpoints rows share.
- `src/components/clients/` (desktop job, part 4): the Clients page's own pieces, all drawn from one client's facts (`clientFacts`, src/lib/clientStanding.js). `MonthlyCard`, `WorkingCard` and `QuietRow` (Cards.jsx), each with its Skeleton and one stretched button; `ClientLook` (the quick look's content, with its Skeleton); `Treat` (the two switches, the plans, Other amount and the bill day); `Reach` (Text, Call, Email, I talked to them); `DraftText` (the words, then Copy or Open in Messages, nothing sends); `parts.jsx` (NextLine, PayLine, OwesValue, JobLine, MoneyLine, PostPics, QuietMeter); `useClientMoves(onPatch)` (one write each, with Undo). The record's computer layout (record/ClientColumns.jsx) uses the same pieces, so a client reads the same in both places.
- `LeadPicker` (Prompt 11): a Sheet with a search over the loaded leads. Props `leads`, `onPick(lead)`, `onClose`, `title`, `description`, `filter(lead)`, `sort`. Used by Print Orders (Link to client, New order), Concepts (Link a lead), Reviews (Link to client).
- `useRoundLog` (Concepts review job, `src/components/RoundLog.jsx`): the Log a round modal and its write, once. `useRoundLog({ onPatchProject })` returns `{ open(project, note), modal, busy }`; `open` takes an optional prefilled note. A round past the included ones is logged as an extra with its fee on the schedule, in the same write. `useClientWorkspace` (the Project section) and the Concepts editor (Log as a round, with the client's change notes as one consolidated round) both use it.
- `SocialsStrip` (`src/components/record/SocialsStrip.jsx`): one tappable row per social channel a lead has, nothing for the ones it lacks; one line with an Add action when it has none. Props `rec`, `onAdd`.
- `PackPicker` (Prompt 11, exported from `src/pages/AdminConcepts.jsx`): the From library picker LeadDetail opens on a concept item. Props `packs`, `industry`, `onPick(pack)`, `onClose`.
- `OrdersImport` (Prompt 12): the print orders CSV import Sheet (paste or file, column mapping, preview, dedupe by email, day, subtotal). Props `existing`, `onClose`, `onCreate(doc)`. Exports `parseCsv`.
- `ClientWorkspace` (Prompt 10, a hook since UI simplification part A): `useClientWorkspace({ lead, projects, patch, patchRaw, onCreateProject, onPatchProject, readOnly, openTab })` holds the state, the writes and the modals the client's Project, Money, Files and Retainer sections share (`cw.modals` mounts once in LeadDetail); `Stepper` is the project stage stepper. Rules live in `src/lib/projects.js`. Styles (`cw-`) ship in `uiStyles`.

## The client record's workspace (client page workspace redesign, src/components/record)

Not kit pieces: record components built from the kit, listed here because a screen reaches for them by name.

### ProfileCard
`rec`, `onOpenProfile`, `onAdd(field)`. Avatar (the showcase logo when there is one), the name (wraps, never truncates), contact person, area and industry, phone and email as links; a row of seven IconButtons (Call, Text, Email, Instagram, Facebook, Website, Maps) that never hides one: a missing channel is dimmed (`is-missing`, `data-missing`) and its tap calls `onAdd` with the field; Copy phone, Copy brand, Open profile. `PROFILE_ACTIONS` and `actionValue(lead, id)` are exported.
Use when: the client record's first card. Not when: a lead or a deal (SocialsStrip).

### ProfileSection
`rec`, `focus` (a field id: opens the Add a detail sheet on arrival). The full profile, grouped Contact, Online, Business, Brand, Notes; filled rows are InlineEdit, the empty ones wait behind Add a detail; Edit all is the header action (`rec.openEditAll`). Registered as the record's `profile` section: a pushed screen on a phone, shown in a Sheet on a computer. `profileGroups(rec)` and `profileSummary(rec)` are exported.

### WorkspaceCards
`rec`. Four cards (Showcase, Planner, Tasks, Concepts) in `.rc-ws-grid`, two by two, four across when the record is 1000px wide or more (a container query). Each card is one stretched button (`.v-stretch`) with its status line, a tiny visual and one Button (`.rc-ws-btn`) above it; the Tasks card's next two tasks are Checkboxes that complete the task. Every number comes from src/lib/workspace.js.

### QuickActions
`items [{ id, label, icon, onClick, disabled }]`. One Chip row (`.rc-quick`, chips `.rc-quick-chip--<id>`), sideways scrolling on a phone.


## Client docs (docs job, src/components/docs and src/pages)

- **DocRow** (`components/docs/DocRow.jsx`): one doc as a row, the same on the client's Docs card, All docs and the More page's Docs section. Title wraps to two lines, a type chip, "Edited 2h ago", a pin mark; one stretched button opens it, `controls` (a Menu) sits above. `client` adds the client's name for lists that span clients.
- **Docs card** (`DocsCard` in `components/record/WorkspaceCards.jsx`): full width at the end of the workspace grid (`grid-column: 1 / -1`), the count, New doc, the three latest rows (pinned first), All docs; its own skeleton, empty state ("No docs yet. Start with a brief or call notes.") and error with Retry.
- **DocEditor** (`components/docs/DocEditor.jsx`): the blocks, the formatting bar, the "+" sheet, the block menu (turn into, move up and down, duplicate, Make a task, delete), the Reference and Link sheets, reorder by dragging the grip (touch-action none on the grip only, so the page still scrolls), swipe a block left to delete with Undo (SwipeRow's new `gate` prop leaves a block alone while its text has focus), the follow up line's Make a task button. `useKeyboardInset()` is how far the keyboard covers the layout viewport.
- **RichText** (`components/docs/RichText.jsx`): `renderRuns` and `domToRuns` are the only two places text crosses between the page and the runs. **TitleField**: the big title. **BlockView**: a doc drawn read only (the print sheet), every string as React text and every link through `safeHref`.
- **NewDocSheet**, **MakeTaskSheet**, **DocTemplatesPanel** (Settings, Doc templates), **docs.styles.js** (the editor's and the print sheet's CSS).
- **AdminDocs** (`pages/AdminDocs.jsx`): All docs per client and across clients; search by title and block text, type chips, a client select, sort by edited or created, swipe right pins, swipe left deletes with Undo, long press opens the row's sheet, a Menu on a computer.
- **useScrollFade** (`components/record/useScrollFade.js`): a sideways row says which edge has more (`data-fade`) and the CSS fades it; the profile's channel row, the quick action chips and the formatting bar use it.

## The email system (src/pages/AdminCompose.jsx, src/components/email, docs/EMAIL.md)

- **AdminCompose** (`pages/AdminCompose.jsx`, /email/compose?record=&template=&project=&invoice=): send mode (the head card with the template row and the To and Cc fields, the editor, the preview, the footer with Send, its menu for Send test to me and Send tomorrow, the Missing fields banner with a chip per value and where it is set) and template mode (Settings' Edit: the same editor over the default, Save as my default, Reset). A focused chrome on a phone: Back saves the device draft. The delivery template adds the Checkbox "The Drive folder is shared as Viewer", sent with the request.
- **EmailEditor** (`components/email/EmailEditor.jsx`): the blocks as rows (a block's icon, its summary, a move up and down, a delete), the fields of the selected block, the Insert field chips (`.ee-fields-row` sideways on a phone), the add block sheet in ADD_ORDER; `pay` and `totals from` blocks show a note instead of rows.
- **EmailPreview** (`components/email/EmailPreview.jsx`): the server's HTML in a sandboxed iframe (srcdoc, `sandbox=""`: no scripts, no same origin), Phone or Desktop width, the plain text part behind one button; `stale` dims it while a new render is in flight.
- **EmailLogSheet** (`components/email/EmailLogSheet.jsx`): one logged email, fetched with its html, the status pill with Automatic and To me, the error on a failure, Send again (Compose prefilled), Cancel send on a queued entry, Send now and Edit on a draft (the duplicate guard asks through useConfirm).
- **EmailSettingsPanel** (`components/email/EmailSettingsPanel.jsx`, Settings, Emails): the connection card (Connected or Not connected yet, the sender InlineEdits, Send test to me with a LeadPicker), the invoice terms per kind, the templates by group (a row opens its sheet: the Automation SegmentedControl when a rule drives it, a Toggle per option, Edit, Send test, Reset), Recent sends (`settings.emails.recent` empty state).
- **EmailsSection** (`components/record/EmailsSection.jsx`): the record's Emails section in lead, deal and client modes: Email (opens Compose on the suggestion), the rows (`.rc-email-row`, one stretched button each, the status pill, the date), the EmptyState `record.emails`, the ErrorState with Retry.
- Next up (`pages/AdminTasksHome.jsx`): a task carrying `emailId` (src/lib/compose.js emailTaskOf) gets Send (`.nu-send`) as its one control and Send email and Edit email in its menu; Send posts `{ id, send: true }` and the list reloads, Edit opens Compose on the draft's template, project and invoice.
