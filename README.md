# TODAY Artkit

Internal web-based tools for the TODAY show multimedia/production team. No build step — plain HTML/CSS/JS, deployable as-is (e.g. GitHub Pages).

## Running locally

```
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

## The interface

**TODAY Artkit** is the name on screen; the repository, the folders and the
internal identifiers still say toolbox, which is deliberate — a mechanical
rename would churn every file and bury the changes that matter.

**The application's branding is supplied artwork**, in `assets/artkit/`: the
ARTKIT lockup and the home and download icons, with the files as delivered
kept in `source/` and `build-icons.py` writing what the page draws. The icons
needed cropping more than resizing — about 70% of each one as delivered is
transparent padding, which would have rendered the glyph small and off centre
— and the lockup is sized by its height so the integer rounding costs 0.001
of its 7.252:1 rather than 0.021. Nothing is recoloured: the icons arrive as
`--purple-600` exactly and the lockup as black plus the brand coral.

The lockup is one piece of artwork and carries the page heading by itself, so
there is no word set beside a mark. It appears wherever the application names
itself — the home page and both workspace headers; a page whose band carries
its own name keeps the TODAY mark and that name. The marks inside the
graphics are untouched.

The design system is `assets/toolbox.css` and nothing else: the grounds,
surfaces, one shadow and a set of control primitives, all derived from the
colour ramps already there, so the interface cannot drift from the palette
the graphics are made from. The primitives style elements the tools already
use — a bare range input, a checkbox, a button — which is how the redesign
reached the five editorial tools and Split Image without touching one of
their layouts.

- **Selection is purple, action is coral.** `--select` means "this is the one
  you are on"; `--accent` means "this does something". Named by role, so a
  new control needs no decision.
- **One shadow.** Depth is a white panel on the lavender ground, not stacked
  shadows.
- **Every page shares one header**: the lockup, a way home, and Export hard
  right where there is something to export. The middle of the bar carries the
  template's name while you are working in one, and a **‹ back** when you are
  not — so the editorial templates, Split Image and the two card workspaces
  all open into the same shell. Each tool's old Download panel is gone; its
  Export is in the bar, and opens the same dialog with the file-naming rule
  and today's date already in it. **The ARTKIT lockup is a way home too** — click the mark and you are
  back at the Artkit home page — and the round home icon stays beside it, so
  there is still an explicit control to look for. The card types sit in the left column and the thumbnails are a
  filmstrip under the canvas — the arrangement the supplied mockup draws.
  Both come from `assets/carousel.js` and `assets/carousel.css`, so the move
  was one change for two workspaces.
- **The card did not shrink.** The strip's 76px thumbnails were measured
  against the height budget: the Builder's card is still 504×630 at
  1440×900 and the Cooking Club card still 480×600. The style bar leaving
  the centre column, the filmstrip arriving and the download row leaving for
  the header cancel each other out exactly.
- **Export is a native `<dialog>`** opened from the header, so Escape, the
  backdrop and the focus trap are the browser's. The download handler inside
  it is untouched: all six default cards export byte-identical through the
  dialog to the files they produced before the redesign.
- **Your work is still there when you come back.** Close the tab, close the
  browser, come back tomorrow — the cards in the filmstrip are where you left
  them, with their copy, photographs and crops. It saves as you work; there is
  no save button to forget. Three things worth knowing: it is kept in *this*
  browser on *this* computer, so your laptop and your desktop each have their
  own; a private window or clearing site data loses it; and two tabs open on
  the same workspace will overwrite each other.
- **Delete all clears the series**, from the tile beside `+` under the cards,
  leaving one blank card to start again from. It asks first — *Delete all 6
  cards and start over?* — and Escape or a click anywhere else takes the
  question back. Deleting a single card is still the trash on that card,
  which is why this one says *all*.
- **The date is already in the file name.** The dialog asks for
  `subject-yourinitials-YYMMDD` — *Ex: Craig-Melvin-birthday-TE-261216* — and
  opens with today's date in the box and the caret in front of it, so typing
  `Craig-Melvin-birthday-TE` is the whole job. The date is read when the
  dialog opens rather than when the page loads, so a workspace left open
  overnight gets tomorrow's date tomorrow, and only the date the tool put
  there is ever rewritten: reopening never stacks a second one on a name you
  have typed.
- **The gradient has one colour.** The eyedropper and the Auto chip are gone;
  `GRAD_BASE` is `--blue-200`, which is the colour the reference card
  already blended its scrim from — so the reference design is byte-identical
  and still renders rgb(98,112,122) at the design's strength. A card with a
  photograph now gets that same cool grey rather than one sampled from the
  picture, which is what one approved colour means. The switch, Strength and
  Height are unchanged, as is the Place-derived placement.

Three things the redesign brief asked to preserve do not exist and were not
built: there is no autosave or saved project (nothing survives a reload), so
no old card can carry a picked gradient colour, and there is no
full-carousel export. Each is a separate piece of work.

## Structure

The home page lists categories; each category page lists its templates.

```
/                             Toolbox home
/editorial-templates/         Editorial Templates — 5 templates
/social-templates/            Social Templates — TODAY, TODAY Food
```

The Split Image Generator lives at `/split-image/` and is listed under Editorial
Templates; it is a general-purpose split tool rather than a fixed franchise
layout, but in practice it sits alongside Trivia Tease, which is itself a split.

## Templates

### Editorial Templates (`/editorial-templates/`)

A hub page collecting reusable layouts for recurring franchises and other editorial projects. Each template is a fixed, non-configurable layout so the same graphic comes out identically every time it's rebuilt.

#### Trivia Tease Template (`/editorial-templates/trivia-tease/`)

- 15-box split: 5 across × 3 down at 2400×1200, so every box is 480×400.
- Layout and output size are fixed by design — there are no split or size options.
- Fill each box with either an image or a flat color:
  - Image: upload one per box via the buttons above, or drag an image file straight onto a box (or its upload slot) to drop it in; each is cover-fitted, drag on the canvas to reposition, use each slot's zoom slider to scale.
  - Color: pick from the dropdown under the file input — all 36 palette colors (six ramps × six steps) plus white, grouped by ramp, with a swatch showing the current pick.
  - The two are mutually exclusive per box — setting one clears the other. Choosing the blank dropdown option empties the box again.
- White dividers on every seam, matching the Split Image Generator.
- Enter a file name and export as a single flattened JPG at full 2400×1200 resolution.

#### Word Explain Template (`/editorial-templates/word-explain/`)

- A single word (typed in, all-caps on render) centered on a solid background, with an underline in the same color spanning the word's rendered width.
- Output size: 2400×1200 or 1000×1000 — no split options, since this is a single text panel.
- Word is set in Mada Black (self-hosted at `assets/fonts/Mada-Black.ttf`), sized to a fixed fraction of the canvas height; if a longer word would overflow the safe margins at that size, the font shrinks just enough to fit — it never wraps or exceeds the canvas.
- Word/underline color and background color are each an independent dropdown, same 36-color palette + white component used in Trivia Tease.
- Enter a file name and export as a single flattened JPG at full output resolution.

#### Tease Image Branding Kit (`/editorial-templates/tease-image-branding-kit/`)

- One image, or a 2-split, with a branding bug composited into a bottom corner.
- Layout: Single Image or 2-Split. The 2-split reuses the Split Image Generator's
  divider code verbatim (`DIVIDER_THICKNESS = 12`, a flat white stroke that is not
  scaled to the canvas) and its strip geometry, so the centre line is the same line.
  Verified by diffing both tools' output on the same two images: outside the bug the
  canvases are pixel-identical at 2400×1200 and 1000×1000.
- Output size: 2400×1200 (2:1) or 1000×1000 (1:1).
- Logo: TODAY 75 (default) or TODAY ARCHIVES, chosen from a dropdown that is
  built from `LOGOS` in `app.js`, so another bug is one map entry.
- Every logo lands in the same box: `getLogoRect()` fits the artwork into a
  square box by its *longer* edge and centres it, rather than assuming the
  artwork is square. TODAY 75 is square and fills the box; TODAY ARCHIVES is
  1.0988:1, so on the 2:1 it renders 288×262 centred in the same 288px box —
  same optical centre, bottom edge 13px above the 75's. Switching logo changes
  nothing outside that box.
- The ARCHIVES wordmark is white with no outline or backing plate, so it reads
  over a dark photo and disappears into a light one. The 75 badge sits on a
  solid circle and reads on anything.
- Upload one image (button or drag-and-drop); it is cover-fitted to the frame, drag to reposition and use the zoom slider to scale.
- Bug corner: bottom-left or bottom-right (bottom-right by default, matching the reference example).
- The bug is fixed — its rect comes only from constants, the chosen corner and the output size, and it has no hit test, so dragging always moves the photo underneath and never the logo.
- Bug geometry derives from the approved 2400×1200 reference (288px, 72px from the side, 90px from the bottom). Size scales with the geometric mean of the frame (`288 / sqrt(2400*1200)`), so it keeps the same visual weight in any aspect — 288px on the 2:1, 170px on the square. Margins are multiples of the bug itself (72/288 and 90/288), which reproduces the reference exactly and carries over to any format; per-axis fractions of the canvas would not survive the aspect change.
- Artwork lives at `assets/today-75-logo.png` and `assets/today-archives-logo.png`, each pre-trimmed to its alpha bounds
  (the source carries uneven transparent padding that would otherwise skew size
  and margins) and downscaled to 576px. `assets/today-vault-logo.png` is kept
  but no longer referenced, so the VAULT bug can be restored without redoing
  the trim.
- Enter a file name and export as a single flattened JPG at full output resolution.
- The former `/editorial-templates/today-vault/` path redirects here.

#### Challenge Calendar Template (`/editorial-templates/calendar/`)

- Recreates the "31-Day Walking Streak" Start TODAY calendar exports: a 792×612 artboard (US Letter landscape), measured from the reference files and scaled as a whole so proportions never distort at any screen width.
- All text is set in Mada (variable weight, self-hosted at `assets/fonts/Mada-Variable-*.woff2`, OFL license alongside).
- The calendar is always editable: click the headline, month, year, "Challenge", or any day box to type directly on it. The settings panel below has tabs for content (calendar name, number of days, week boxes, day tab label, fill all days), color themes, custom colors, and download.
- Day boxes all use the same default size (16px on the artboard). A box whose text would need more than 3 lines shrinks — that box only — down to an 8px minimum; the box itself never resizes. A box that still can't fit is outlined red while editing (the outline never appears in the export).
- Colors are limited to the approved palette sampled from the references (five accents, their five tints, and white). "Color themes" reproduces each reference combination; "Custom colors" sets each part (background, banner, headline text, logo, day tab, tab text, cell, cell text) individually.
- 1–35 days (7 columns × up to 5 rows); "Match month" sets the count from the month/year shown.
- Optional week boxes fill the empty grid slots after the last day (days + weeks ≤ 35). Each week box's tab label ("WEEK 1") and text are edited in place on the calendar. Week tabs are set heavier and tighter than day tabs, and all week boxes share one text size (the smallest any of them needs), matching the reference.
- The working calendar is saved automatically in the browser (localStorage), so it's still there after a reload.
- Download tab: export as a 2376×1836 JPG (3×). The file name defaults to the month, year and headline.
- Code: `calendar-data.js` (palette, themes, default content), `calendar.js` (the reusable `TodayCalendar` component), `calendar.css` (the design), `app.js` (page controls). Change the defaults a new calendar starts with in `createCalendar` in `calendar-data.js`.

#### Split Image Generator (`/split-image/`)

Builds split-image graphics for social/promo use:

- Layouts: 2-split, 3-split, 4-split (straight vertical dividers), or 4-split grid (one vertical + one horizontal divider crossing in the middle, forming a 2x2 grid). Divider position is fixed and evenly spaced — not user-adjustable.
- Output size: 2400×1200 (2:1), 1920×1080 (16:9), or 1000×1000 (1:1 square). Square output only supports the 2-split layout.
- Upload one image per panel via the buttons above the canvas, or drag an image file straight onto a panel (or its upload slot) to drop it in.
- Drag within a panel to reposition its image, and use each slot's zoom slider to scale it.
- Enter a file name and export as a single flattened JPG at full output resolution.

New templates are added as subfolders here and linked from the hub page.

### Social Templates (`/social-templates/`)

**What the page is called and what the code calls it.** A brand band is the
TODAY lockup plus the word that follows *TODAY*, so the root reads lockup +
"Toolbox" and `/social-templates/food/` reads lockup + "Food", i.e. **TODAY
Food**. The Carousel Builder is called simply **TODAY**: no word is left, so
the lockup is the page heading itself. The folders, the internal identifiers,
the export filename prefix `cooking-club` and the engine notes below keep the
original names on purpose — renaming them would change the name of every
exported file and bury the changes that matter in a mechanical diff. Read
"Cooking Club" below as the engine behind TODAY Food, and "Carousel Builder"
as the one behind TODAY.

Four workspaces are live from the Social page — **TODAY**, **TODAY Food**,
**TODAY with Jenna & Sheinelle** and **Franchises** — and two more are
announced and not built: **Read with Jenna** and **TODAY Parents**. Each of
those two is a tile in its own colour's pale tint with a *Coming soon* line,
and each is a `<span>` rather than an `<a>` — with no `href` there is nothing
to click, nothing for Tab to reach and nothing to drag, so no empty page had
to be invented to link to. `tests/landing.js` checks that mechanism rather
than the look of it.

#### Food — Cooking Club Headline (`/social-templates/food/`)

A TODAY Cooking Club headline card: a photograph to all four edges, a coral
corner carrying the lockup, a star rating, and a headline whose every line
sits on its own white rectangle. 1200×1500, exported at JPEG quality 1 like
the rest.

Its own engine, deliberately. The Carousel Builder's card carries byte-exact
regression hashes and three layouts of its own, so the way to keep this
template from moving that one is not to share a file with it — what is shared
is everything already standalone (the faces, `toolbox.css`, smart punctuation,
the proofreader) and what is ported is the proven machinery: the
capability-probed measuring, the greedy wrap, the transparent editing overlay
and the photo panel with its pan and zoom.

- **Measured off the supplied mockups, then made consistent.** The headline is
  Source Sans 3 Black at 90px — the mockup's "Pumpkin Spice Latte Is" inks
  906px and that face at that size inks 908 — in the Charcoal the toolbox
  already uses. Each line's white box is the line's own measured width plus 21
  each side, and its height is the *face's* whole ink band plus the padding —
  98 at 90px — so every box is the same height whatever letters are in it.
  The boxes are 14 apart, and everything scales with the type size as em
  factors.
- **Each line's ink is centred in its own box.** Sizing the box from `Hg`
  looked right and was not: real title-case copy inks 67 above the baseline,
  because the dot on an `i` rises above the cap, so every line ended up flush
  against the top of its box with all the white below it — the supplied
  mockups have the same fault. The box now comes from the face's own extremes
  and each line is centred on its own measured ink, so an all-caps line
  (which inks 62) and one with descenders (86) both sit evenly. The boxes and
  the gaps between them never move; only the type inside them does.
- **The corner is derived from the Instagram crop.** The triangle is a 45°
  right isosceles flush to the top and **left** edges with **390px** legs, and
  the 180px lockup inside it sits 20px from the top and 20px from the line
  where the Instagram profile grid cuts the card — not from the card's own
  edge, which is what used to clip it (see *Social placements* below). So
  `LOGO_X` is `GRID_INSET + CORNER_CLEAR` = 58, and the triangle follows from
  it:
  `TRI = LOGO_X + LOGO_W + CLEAR + LOGO_H × LOGO_DIAG_INK + CLEAR × √2`. That
  is the same equation that used to give the clearance from a fixed 351px
  triangle, with the lockup's x no longer equal to its y — put 20 back in
  for both and it returns 351.9, the corner it replaces. The triangle still
  bleeds to the physical corner, because losing a slice of coral in the grid
  costs nothing; only the lockup moved. The clearance is measured to the
  **artwork**, not
  to its bounding box: whichever of the lockup's bottom corners faces the
  diagonal is empty, so its ink reaches only 0.6354 of the way down in the
  45° direction against the box's 1.0, and that is what lets the logo be 20%
  bigger inside the same corner — 20px of air on all three sides, where the
  bounding box would allow 2.4. `build-logos.py` prints the number for each
  lockup, for both bottom corners, since a top-left triangle binds on the
  right-hand one and a top-right triangle on the left.
- **One lockup, one size, one spacing.** Every Cooking Club card draws the
  mark through a single `drawLogo()` at 180 × 163, its height derived from
  the artwork's own ratio so it can never be stretched, and the two cards
  with a corner get it at the same 20px from the top and from the left
  because one function places it. The Cover card is the deliberate
  exception: its lockup is centred in the coral headline tile, which is that
  card's branding block, at the same size.
- **The headline is typeset, not just wrapped.** A single word stranded on
  the last line, a last line left as a sliver, or a lone word marooned in the
  middle of the block are each detected and rewrapped — at the same line
  count, the same size and the same copy, so nothing else about the
  composition moves. The pass is **gated**: copy whose rag is already good is
  left exactly as it fell, because an over-eager engine is worse than none.
- **Press Enter for a manual break.** The writer can put a word on the next
  line themselves; the automatic pass never moves that break, and the copy on
  either side of it is still wrapped and balanced on its own. The break is a
  real character in the card's text, so it rides in the card's state, lands in
  the export and survives switching cards. Enter absorbs the space it stands
  in for and Backspace puts it back, so breaking and unbreaking are exact
  inverses, and alignment is unaffected either way — both lines share the same
  left edge, or the same centre axis.
- **The rating is drawn, not typed.** Five geometric star paths — a font would
  render differently wherever the tool is opened, and a glyph cannot be half
  filled — in the brand coral `#FF503C`, with an empty star outlined in
  neutral grey and a half star outlined in coral with its left half filled. A
  stroked star is drawn on a smaller path than a filled one by a measured
  amount: a star's point is 36° wide, so a mitred join there runs out to 1.62
  times the stroke, which made the outlined stars 58px against the filled
  ones' 46. Value 0–5 in halves, an editable review count that can be hidden,
  and the whole block can be hidden.
- Place is Bottom or Centre, Align is Left, Centre or Right, and no
  combination can run into the corner: a box crossing `(W − x) + y < TRI`
  counts as overflow, so the fitting sweep moves away from it. Copy too long
  for the card steps 90 → 65 and then says so rather than shrinking on.
- The lockups live in `assets/food/`, the three supplied files untouched in
  `source/` and a 400px render copy built by `build-logos.py` beside them.
- **The photograph rotates.** Quarter turns from two buttons, a ±15° fine
  slider for a crooked horizon, and Reset. It is non-destructive — two
  numbers applied at draw time, never a change to the upload — and the card
  stays covered at every angle, because the cover scale and the pan limits
  are both measured along the image's own axes rather than the card's. Zoom,
  drag-to-reposition and cropping work on top of it, and the rotation
  travels with the card into the thumbnail and the export. Only the
  photograph turns: the headline, its white boxes, the rating and the
  corner are drawn over it.
- **One workspace, shared with the Carousel Builder.** `assets/carousel.js`
  is the Builder's own rail, made configurable rather than copied: the
  styles, the state signature, the blank template and the element ids are
  options, so the same code runs both. Cooking Club switches on two controls
  the Builder does not have — duplicate and reorder — and the Builder's rail
  is unchanged, which the suite checks by loading both pages.
- **One set of machinery, two cards.** `card-core.js` holds what is true of
  any card on this canvas — the measuring, the greedy wrap, the corner and
  the quality-1 export — and both Food cards draw from it, so there is a
  single corner treatment rather than one per card. It was extracted from
  the headline card rather than copied, and the headline card's default
  canvas hash is asserted in the suite to prove the move changed none of its
  pixels.

#### Cooking Club Recipe

A second card style in the same workspace: an ingredients card on the same
canvas and the same corner, in the brand's cream.

- **The scale was solved, not eyeballed.** Against the supplied mockup's own
  strings: the title is Source Sans 3 Black at 90 (inks 459 in the mockup,
  460 in the face), section headings Bold at 52 (three strings, all solving
  to 52), ingredients Regular at 38 with the quantity in Bold. The copy sits
  in the same 1000px box the Carousel's Text card uses, and the rules are 3px
  across it.
- **No design controls.** The title, the ingredients and one column or two.
  The background, the type sizes, the spacing and the dividers are the
  template's decisions.
- **Two forms of fraction.** A standalone one is set on the line at full
  size — `1/2`, `3/4`, `2/3` — so its numerals are the same type, weight and
  baseline as a whole number; a stacked ½ cannot be, however it is drawn. A
  fraction inside a mixed number stays stacked, smaller and raised as a
  superscript beside its full-size integer. The mixed form is built from the
  face's own digits and fraction slash, because the self-hosted subset
  carries ½ ¼ ¾ but not ⅓ ⅔ ⅛ ⅜ ⅝ ⅞.
- **A derived measurement column**, the widest quantity on the card plus a
  gutter, so every description — and every wrapped line — starts at the same
  x.
- **The title wraps.** A long one breaks at word boundaries onto a second
  or third line inside the card's own measure instead of running off the
  right edge; nothing is clipped at either end, every line sits on the
  100px margin, and the leading is the one the Cover card already uses for
  this face and size.
- **Sections and dividers.** Any number of sections with optional headings,
  rows added, deleted and reordered. A rule is drawn only between groups the
  reader can see and never after the last; a recipe with no headings is one
  continuous list.
- **Drag to reorder.** A subtle grip on every ingredient row and every
  section heading: pick it up, drag it, and a coral rule shows where it
  will land. An ingredient moves within its own section and carries its
  quantity with it; a section carries its heading, its rows and their
  order. Mouse and touch both work, the grip is in the tab order and the
  arrow keys move the item from the keyboard, and what changes is the
  recipe itself — the new order is in the save, the reopen and the
  export.
- **Fitting is three moves, in that order.** The block rises to use the
  height the card already has, stopping where the title would reach the
  corner rather than at the page margin; then the ingredient size steps
  down a pixel at a time to its 30px floor, and climbs back when content is
  removed; and only then does the title itself step 90 → 82 → 74 and no
  further. The section headings never shrink at all, and the title is
  never less than 1.42× them, so it cannot be mistaken for one. (The
  corner is top-left and this card sets its copy on the left margin, so
  the two meet: the rise gives up about four rows of capacity to keep the
  title off the coral.)
  Past the floor the card warns and the overflow continues onto a new Recipe
  card in the carousel.
- **One or two columns**, chosen by the user, with an 80px gutter and the
  columns balanced by rendered height rather than by count.

#### Four list formats on the Text card

One **List style** selector in the Text controls, four formats of the same
body copy — and no separate Listicle template, because a list is what the
Text card's paragraphs already are:

| Format | Marker |
|---|---|
| **Plain text** | none — body copy as it has always been |
| **Bullets** | a round disc in the margin column |
| **Numbers** | `1.` `2.` `3.`, renumbered automatically |
| **Checkboxes** | a square, empty or ticked, one state per item |

- **A paragraph is an item.** Switching format never touches the words or
  their order, and everything the body already does goes on working:
  inline **Bold** and *Italic*, manual line breaks, the paragraph spacing,
  an inset image dropped between two items.
- **Proper hanging indents.** The marker sits in a column inside the card's
  own margin and the copy is indented past it, so a wrapped line starts
  under the first letter of its item rather than under the marker. The
  column is derived from the widest marker on the card, which is what keeps
  `9.` and `10.` in line, and it scales with the type.
- **Enter starts the next item**, Shift+Enter breaks the line inside the
  one you are in, and Enter at an item's start does nothing — so the key
  cannot leave an empty bullet behind. **Alt+↑/↓** moves the item you are
  in, and the numbering follows.
- **Checkboxes tick on the card.** Click the box to fill it and click again
  to clear it; the state belongs to the item, so it travels when the item
  moves and comes back when the card is reopened. In the exported JPG it is
  a graphic, not a control.
- **The typography is the card's own.** Source Sans 3 at the approved 65px,
  stepping down no further than 52 when the list grows, Libre Bodoni Bold
  over it, and the lockup's margin protected. Choosing a list puts the card
  on Left — a marker needs a left edge to hang from — which you can see in
  the Align control.

#### The Meme card

One editor, six arrangements. Pick a layout, drop a photograph into each
panel and write a caption for it — the white strips with charcoal lettering
that the TODAY meme graphics are made of.

| Arrangement | Panels |
|---|---|
| **Single panel** | the whole card |
| **Two vertical** | two side by side |
| **Two horizontal** | two stacked |
| **Three horizontal** | three stacked |
| **Four grid** | a 2 × 2 grid |
| **Text only** | no panel at all |

- **Panels are equal divisions of the card**, edge to edge, with no gutters
  and no border — which is what the Figma references are, measured.
- **A photograph per panel.** Click a panel's slot in the toolbar or drop a
  file straight onto the panel you want it in; the one it would land in is
  highlighted. Drag inside a panel to reposition the picture, Zoom to crop
  it, Reset to undo the crop. A photograph is held inside its own panel by
  the arithmetic rather than by a rule, so it can never be panned into its
  neighbour.
- **Drag a photo to another panel to move it there.** Carry it across and
  the panel you are over lights up while the one you took it from dims — the
  cropping stops the moment it becomes a move, so you can drag back and
  carry on cropping if you did not mean it. Let go and the two panels trade
  places, captions and all.
- **Two kinds of caption, one at a time.** Each panel can have its own, or
  the card can have one centred across the whole of it — the treatment four
  of the six references use. They are alternatives, so turning one on turns
  the other off; whatever you had typed is kept and comes back with it.
- **The white box fits the words**, line by line, with the padding on the
  type's own advance rather than on its ink; a two-line caption gets two
  fitted strips rather than one box across the panel. Captions are always
  centred in their panel — there is no alignment to set, because a fitted
  strip is centred in every one of the references. Top, Centre and Bottom
  place a caption in its panel, and those three are the whole of where it
  can go — text does not move under the pointer here, so a caption can never
  drift out of the panel it belongs to. The words themselves are an ordinary
  text field: click into them, double-click to pick a word, drag to select.
- **White or yellow**, per caption, so a conversation graphic can tell its
  two speakers apart the way the published ones do.
- **The TODAY logo gets out of the way by itself.** It sits bottom-centre
  unless a caption is already there, in which case it moves to the top-left
  corner — which is what the references with a caption per panel do. There
  is nothing to set: if a caption at the top then runs into that corner too,
  the card says so rather than moving your words.
- **Or use ↑ / ↓ on the selected panel**, which is the same swap between
  neighbours — either way the third reaction can become the first without
  re-uploading anything.
- **Nothing is discarded by a layout change.** Going from four panels to one
  and back brings every photograph and caption with it.
- **Captions are never truncated.** They are set at the approved size, step
  down within limits when they have to, and past that the edit is refused
  with *Shorten caption.* — the card is not changed by one pixel.

#### Four picture tools, four names

| Feature | For | Shape |
|---|---|---|
| **Background image** | Full-card photography | The whole canvas |
| **Inset image** | Supporting photography | Horizontal, square, vertical |
| **Social comment** | Audience reactions and screenshots | The screenshot's own |
| **Image bubble** | A small circular portrait | A circle |

The toolbar uses those names throughout, on every card type. A card can
carry a Background image, an Inset image, a Social comment and two bubbles
at once; each keeps its own position, size, crop and settings, and each
keeps clear of the others.

#### Inset images (all three Carousel card types)

- **One Inset image control, on every card type**, in the shared half of
  the toolbar with Logo and Align — *Add image*, the three shapes, Zoom and
  a remove button, and nothing else.
- **It belongs to the text composition.** Centred type centres the picture
  on the card's axis; left-aligned type puts its left edge on the copy's
  own left edge. Change the alignment and the picture moves with it, at
  once, keeping its size, crop and zoom. Nobody has to re-centre a
  photograph by hand, and a resize cannot walk it off the anchor — so a
  drag moves it up and down, through the space the type leaves.
- **One set of rules on every card**: the three shapes at 70%, 50% and 45%
  of the card's width, a 220px minimum, a maximum of the card's own text
  measure, 60px off every card edge and 40px of air around any ink. The
  numbers are read off the measure each card already sets its copy in
  rather than written out per template.
- **Placed by hand, like a bubble.** Click the photograph to select it, drag
  it through the space there is for it, resize it from the corners,
  Shift-drag to move the picture inside its frame. No positioning buttons.
- **Three shapes**: horizontal 4:3, square 1:1, vertical 3:4, starting at
  70%, 50% and 45% of the card's width. Switching between them keeps the
  frame's area, so the picture holds its visual weight.
- **It cannot cover anything.** The frame is held clear of the headline, the
  body, the quote, the source, the caption, the bubbles and the lockup, and
  inside the card's margins; a drag into any of them is pushed back to the
  nearest legal spot. The type never moves to make way.
- **It fits itself when it arrives.** With centred type there is no room for
  a full-size picture above or below the copy, so a new one starts at the
  standard size and steps down until it fits. After that the size is yours:
  a later change with no room holds the picture and says so rather than
  resizing it for you.
- **Move the headline and the picture answers.** Switching Place — Top,
  Centre, Bottom — or growing the copy into the frame moves the frame, the
  shortest distance that clears the type and then to whichever side of the
  card has room. A frame the moved type still clears is left exactly where
  you put it.
- **When there is no room it says so** rather than being placed badly or
  shrunk, and it drops into place by itself as soon as the copy is shortened.
- **Nothing is stretched**: the photo crops to fill its frame, and the export
  is the preview at full quality.

##### On the Text card, it goes *in* the copy

A card that is all copy has nowhere to float a picture — measured, a Text
card carrying real copy has no legal spot for one at any size worth having —
so there the image is an editorial block in the content sequence instead.

- **Four kinds of place, one gesture.** Above the body copy, between the
  headline and the body, between any two paragraphs, or below the final
  paragraph. Drag the picture and a guide shows the boundary it will land on;
  let go and the copy reflows around it.
- **The spacing is automatic** — one line of body copy above and below — and
  it shrinks with the type, so the rhythm holds at any size.
- **The type gives first, within its limits.** The body steps down from 65 to
  52 and the headline from 100 to 85, exactly as it does for long copy. The
  approved sizes are never passed.
- **If it still will not fit, the picture waits.** The card says *The content
  is too long to accommodate an image. Please shorten the text before adding
  an image.* and places it the moment there is room. No paragraph is removed,
  no line is clipped, nothing is set below its minimum and nothing reaches
  the lockup. A move that will not fit hands the picture back to the boundary
  it was on.
- **The crop, the zoom, the shape and the caret all survive it.** Resizing,
  reshaping, panning, replacing and removing work as they do on a floating
  picture, and a click in the copy under the band still lands on the
  character under the pointer.

#### Moving the frame, or the picture inside it

Two editing modes, as the bubble has always had:

- **Drag** the frame to move it, or a corner to resize it.
- **Adjust** — the button in the picture's own controls, a double-click on
  the canvas, or holding Shift — moves the *photograph inside* the frame
  instead, to choose the crop. The outline goes dashed and the cursor
  becomes a grab, so the two are never confused.

#### Social comment

For screenshots of Instagram and Facebook comments, X posts and replies —
anything an audience said that belongs in the story.

- **The frame is the screenshot's own shape.** Its aspect comes from the
  file, so nothing is ever cropped to fit a photographic preset: a two-line
  comment gets a compact frame, a long thread a tall one.
- **Width is the only size control**; the height follows it. *Reset* puts
  the frame back to the screenshot's own proportions at full width, which
  is also the undo for a zoom.
- **It starts as wide as the copy** — the most legible the card allows —
  and steps down only as far as it must to fit the space the type leaves.
  It never goes below 600px wide on its own: below that a phone
  screenshot's text stops being readable, so the card says the screenshot
  needs resizing or the copy shortening instead.
- **The text stays crisp.** The screenshot is drawn from the decoded
  original in one pass and exported at full quality; measured, every edge
  of its text survives into the JPG.
- It moves, selects, resizes, zooms, adjusts, replaces and removes exactly
  as the Inset image does, keeps clear of the type, the lockup, the bubbles
  and the other picture, and can be dropped between paragraphs on a Text
  card.

#### Cooking Club Cover

A third card style: a 3x3 grid of seven photographs around a coral headline
tile.

- **The grid is arithmetic, not placement.** One margin and one gutter, both
  30, give `COL = (1200 − 60 − 60) / 3 = 360` and
  `ROW = (1500 − 60 − 60) / 3 = 460`. Every photo tile is **360 × 460** and
  the headline tile is **750 × 460** — two columns plus the gutter, one row
  tall. Both sums land exactly on the canvas, so no rounding can accumulate,
  and the suite measures the tiles off the rendered pixels to prove it.
- **Seven independent photographs**, each with upload, zoom, drag to
  reposition, 90° rotation with a fine trim, and clear. Each fills its tile
  at any angle; editing one never touches another.
- **Drop a photo where it goes.** A file can be dropped on a slot in the
  panel or straight onto its tile on the card, and while it is over the card
  the tile it would land in is washed and outlined — the useful thing to say
  about a cover being which of the seven. Any photograph can be replaced at
  any time, and each slot previews the one it holds at the tile's own
  proportion, so the panel reads at a glance.
- **The headline tile** carries the real lockup at the size the other
  Cooking Club cards use, an editable headline and an editable date. The
  headline's line breaks are balanced rather than greedy, so no word is
  left alone on a line, and the type steps down to the Social floor of 65
  before the card warns. One, two and three lines all fit.

#### Social Card (`/social-templates/social-card/`)

Recreates the Figma social card frame as a reusable template: drop in an image,
edit the copy, export a 1200×1500 JPG.

- Layout is measured from the supplied reference, not estimated. Text box is
  1000px wide and centred; at the reference copy the rendered baselines match
  Figma exactly — headline 1009/1074/1139/1204, dek 1276.5/1331.5, eyebrow 932,
  logo 247×34 at y1417.
- Type: eyebrow Source Sans 3 Black 38px/95%/+4% uppercase; headline Black
  100%/+1%; dek Medium 50px/110%/−2%. All white, centred, bottom-anchored.
- **Word spacing, letter tracking and kerning are three independent controls.**
  Canvas `letterSpacing` lands on the space glyph as well as on letters, so
  before this each style's word gaps were decided by its tracking: +4% opened
  the eyebrow's, −2% pinched the dek's to 0.180em, −1% pinched the serif
  headline's to 0.150em, where `Serif Headline` rendered a 6px gap on a 100px
  headline against 18px for `on of` on the same line — a 3.0× spread.

  Each style now states the **total advance of a space** in em, and the
  correction subtracts the tracking back out, so the two never move each other:
  `wordSpacing = wordSpace·size − baseSpace − tracking·size`. Values are
  headline 0.210em (both faces), eyebrow 0.240em, dek 0.200em — optical
  consistency rather than one number everywhere; tracked all-caps need the
  wider eyebrow value or they read as one run-on string. The serif's worst-case
  gap goes 6px → 10px and its spread 3.0× → 2.4×; the sans headline is
  unchanged (its correction works out to exactly 0px).

  `baseSpace()` measures `measureText(' ')` with spacing zeroed and restored,
  memoised per family|weight|size — deliberately not `width('a a') − width('aa')`,
  which also carries whatever kern the font applies between the probe letters.

  Kerning is the font's own: `fontKerning = 'normal'` on the canvas and
  `font-kerning: normal` on the overlay, with **no correction table**. An audit
  of 21 pairs at the production 100px found native kerning already active and
  doing real work (`AV` −9.2px, `WA` −11.2px), zero overlapping ink, and a
  minimum separation of 7.0px (`Ty`); checked again inside whole words, nothing
  collides. The remaining variation in word gaps is the side bearings of
  whichever letters meet — `f H` is always tighter than `i H` — and is not
  something tracking or word spacing should be used to paper over.

  Capability detection is by **behaviour, not presence**: the page probes that
  `wordSpacing`, `letterSpacing` and `fontKerning` actually reach `measureText`
  before relying on them. Without native word spacing, `measureLine()` sums word
  widths plus the target advance and `drawLine()` places each word itself — never
  each character, which would break shaping and kerning within a word. Wrapping
  measures through `measureLine()`, so lines are fitted against the spacing that
  will be drawn. No justification and no stretching: every gap on a line is the
  same width whatever the line's length.
- **Two headline fonts.** A Font control switches the headline between
  **Source Sans 3 Black**, which auto-sizes as below, and **Libre Bodoni Bold
  at a fixed 100px** (114% leading, −1% tracking) from its own Figma panel.
  Eyebrow and dek stay in Source Sans 3 at 38px and 50px either way, so the
  serif option reads as a display headline against a sans deck.

  The bottom-anchored gaps are baseline-to-baseline and so are **per style**,
  not shared: the reference's 77 and 72.5 were measured against a 65px Source
  Sans headline whose caps rise 43px, and Libre Bodoni's rise 76px at 100px —
  reusing them ran the headline straight into the eyebrow. The serif's 110 and
  91.5 were set to reproduce the reference's *visual* clearances exactly: 34px
  from the eyebrow's baseline to the headline's cap top, 22.5px from the
  headline's descender to the dek's cap top, against measured Bodoni metrics.

  Libre Bodoni is self-hosted for canvas use as `'Libre Bodoni Canvas'`, for
  the same reason as Source Sans 3 — the UI's Google-hosted Libre Bodoni is a
  separate family and is unaffected.
- **Headline auto-sizes between 90px and 65px** (Source Sans 3 only; the Libre
  Bodoni option is pinned at 100px and warns rather than resizing). It takes the largest size whose
  block is at most three lines *and* stays below the card's vertical centre.
  Shrinking fits more characters per line, so longer copy needs a smaller size to
  reach three lines — that is what makes the size fall as copy grows. Copy that
  cannot reach three lines even at 65px falls back to 65 (which is what the Figma
  reference itself is: four lines at 65px). If it still will not fit above the
  centre, the UI warns rather than clipping or shrinking further.
- **Text is edited in place.** Clicking any line on the card puts a caret in it;
  typing repaints the canvas live. The editable boxes are a transparent overlay
  laid exactly over the type the canvas draws, scaled from canvas pixels to the
  displayed size, so the canvas stays the single renderer and the preview and the
  exported JPG can never diverge. There are no separate copy fields.
- Wrapping is automatic at the 1000px box, and a word wider than the box is
  broken mid-word — without that a single long token never wraps and runs off
  both edges of the card.
- Eyebrow and dek are optional; the Show toggles collapse them and their gaps.
- **Gradient is derived from the image.** The dominant colour of the band the
  gradient covers is pulled 70% toward `--gray-600`, so a blue image gives a blue
  slate and a warm one a warm slate, while the pull toward the brand neutral keeps
  white text readable on any photo. That rule was back-solved from the reference,
  whose bottom is exactly its own `--blue-200` mixed ~0.69 toward gray-600.
  Snapping to a palette *step* was rejected: the blue, amber and red ramps top out
  far too light for white text. Three controls only — **Colour**, **Strength**
  (drives both how far the colour is pulled toward the neutral and how opaque it
  gets) and **Height** (how far up the card it reaches). The easing exponent is
  fixed at the 1.15 the reference measures.
- **Strength has a deep end, pivoted at the design's own 0.70.** The scrim used
  to stop at `--gray-600` whatever the slider said, so the control had no
  authority at its top: white over the type measured 1.63:1 at 0.70 and only
  1.84:1 at full strength, and the card's foot went no darker than rgb(54,59,67).
  Past 0.70 two things travel. The colour goes to near-black, rgb(11,13,16) at
  the foot; and the easing exponent eases from the reference's 1.15 toward 0.9,
  so the density arrives up the band instead of piling at the bottom. Both are
  needed, and the measurement is why: the foot is where all the density already
  is, so near-black there takes the headline's first line only from 2.4:1 to
  2.6:1 — easing the ramp takes it to **3.26:1**, with the contrast note's
  reading over the whole of the type going 1.84 → **2.55**. At and below 0.70
  the colour is the same integers and the curve the same 1.15, which is what
  leaves the reference card and every look already made untouched. The opacity
  curve is not touched at all: it already reaches 1 at about 0.69, which is
  precisely why the ramp's shape was the thing left to give.
- **Automatic editorial line breaking.** Greedy wrapping — take as many words
  as fit — is what strands widows, and on a 48-headline corpus run through the
  real pipeline **12 produced one**: `System` at 303px under a 958px line,
  `Plan` at 214px under 893px. A gated pass fixes those and leaves everything
  else alone.

  It is **gated on a genuine fault**: a one-word last line under 45% of the
  longest, or any last line under 30%. A line ending on a function word is a
  blemish, ranked on below — never a trigger. Candidates are every arrangement
  with the **same line count** whose lines fit the measure; those still at
  fault are dropped, then any whose shortest line falls under 45% of its
  longest, so a widow is never traded for dramatic unevenness. What survives is
  ranked by phrase grouping first — lines ending on an article, short
  preposition, conjunction or bare numeral — then by raggedness. Nothing
  qualifies, or the enumeration hits its cap: greedy is kept untouched.

  It has **no control**. There was a Typeset: Auto checkbox in the bar; it is
  gone, because switching the pass off only ever bought a widow. The pass is
  gated on a genuine fault and leaves everything else exactly as greedy
  wrapped it, and nothing in the card lets you break a line by hand —
  `blockText()` flattens newlines to spaces, so the renderer owns the wrap
  either way. `window.__card.setTypeset()` stays, because the suite drives
  the greedy path through it to prove the pass still does something: on the
  serif face, `A Decision on the Downtown Redevelopment System` greedy-wraps
  to four lines ending on `System` alone, and the pass returns
  `A Decision / on the Downtown / Redevelopment System`.

  Two obvious designs were built, measured and rejected. Minimising line-length
  variance everywhere turned a clean descending rag (984/861/638) into a zigzag
  (720/954/810) — evenness is not the goal. Treating a function-word line
  ending as a *fault* rewrote the reference dek and destroyed that same rag to
  avoid ending on "the".

  **Isolated interior lines count too.** Looking only at the last line let the
  widow fix trade one fault for another: clearing `Today` produced an isolated
  `American` at 460px under a 990px line. A single-word line that is not the
  last, and falls under 60% of the longest, is now a fault in its own right
  and ranks ahead of phrase grouping in the scoring. The threshold catches
  `American` (46% of its longest), `Downtown` (57%) and `Determined` (59%)
  while sparing `Transforming` (66%) — a long word filling a fair share of the
  measure does not read as stranded. Across the 48-headline corpus this takes
  isolated lines from three to none.

  **The cap counts work, not just results.** `maxCandidates` bounds the
  arrangements that *succeed*, and on a headline too long to fit almost none
  do — the last line overruns the measure, so the path is dropped without ever
  being counted. The walk is exponential in line count, so the result cap
  never fired and typing a very long headline froze the page: measured at
  1.9M explored nodes for 9 lines, 11M for 10, 65M for 11 and 383M for 12,
  that last costing **65 seconds for a single keystroke**. A node budget
  (`maxNodes`) now bounds the search itself and falls back to greedy exactly
  as the result cap does. Typing a 389-character headline went from over four
  minutes, still climbing, to 6.9s end to end — about 17ms a keystroke. Every
  headline that genuinely gets typeset is far below the ceiling: the heaviest
  real case measured is 133 nodes against a budget of 20,000, so no current
  output changes, and the default card's pixels are unmoved.

  Because the line count is fixed to greedy's and the pass runs after the size
  sweep, it **cannot** move the font, size, tracking, word spacing, kerning,
  leading, the gaps between blocks, the ≤3-line rule or any baseline. Only
  where words break. The Typeset toggle turns it off and restores plain greedy
  exactly.

  **One narrow exception.** Some copy has no fault-free arrangement at Libre
  Bodoni's fixed 100px at all: in `The Quiet Revolution Transforming American
  Kitchens Today`, `Revolution Transforming` measures 1175px and `Transforming
  American` 1130px against a 1000px measure, so `Transforming` is stuck alone
  whatever the engine does, and only two 4-line arrangements fit — a widow or
  an isolated word. There the serif steps down 1px at a time to a floor of
  85px, taking the largest size whose composition is fault-free and still
  fits; this headline lands on 88px as 871 / 995 / 631. Exactly one of the 24
  serif corpus headlines steps at all. **Overflow is not a trigger**: copy too
  long for the text area still warns at 100px and is never shrunk.

  There is no grammar model: "phrase grouping" is the function-word, numeral
  and isolation rules above. They are real editorial conventions and catch the
  common cases, but they cannot recognise an arbitrary noun phrase — and in a
  title-case headline every word is capitalised, so there is no signal to tell
  an adjective from the noun it modifies without a part-of-speech tagger.

  The overlay is given the canvas's breaks as newlines (`.edit-text` is
  `pre-wrap`), because the two previously agreed only by both being greedy.
  That rewrite is allowed **only** as a whitespace-for-whitespace swap at
  identical positions — never a change in length. Anything else is refused,
  since rewriting there would eat the character just typed. Equal length also
  means the caret offset survives untouched.
- **The editable's text is the single source of truth, and the canvas renders
  it verbatim.** This is what makes the caret reliable. Previously the canvas
  drew `readEditable()`'s normalised text — `\s+` collapsed, ends trimmed —
  while the overlay held the raw text. The newline mirror above can only apply
  when the two are the same length, so the moment they differed the mirror was
  refused and the overlay fell back to the browser's own greedy wrapping while
  the canvas used engine-chosen breaks. The two layers then disagreed about
  which words were on which line. Measured, caret against glyph: **0px on
  clean text, but 551px with a trailing space, and 722–891px on a long
  headline** — and a trailing space exists for the interval after every space
  the user types. With a double space the canvas's lines were not even
  substrings of the overlay's text, so no mapping existed at all.

  Now line breaking runs on **break-opportunity indices** into the raw string:
  a break consumes exactly one whitespace character and the overlay gets `\n`
  in its place, so the mirror is length-preserving *by construction* and
  always applies. Lines may carry a leading or trailing space when the user
  typed a run of them, and the canvas centres them including that space —
  which is exactly what CSS `pre-wrap` does, verified at 364.4px on both
  sides. Caret and glyph now measure **0px apart in every state**.

  Normalisation happens **once, on blur**: while a block has focus you see
  precisely what you typed, and clicking away collapses repeated spaces and
  trims the ends so the card and the JPG are clean.

  The eyebrow needed its own fix: the canvas uppercases it while its overlay
  was `text-transform: none`, so the two measured different glyphs —
  `Breaking news today` is 386.2px against 432.7px — drifting the caret up to
  23px. The overlay now carries the matching transform. Uppercasing is
  length-preserving for Latin, which is what keeps those offsets one-to-one; a
  character whose uppercase form is longer, such as German `ß` → `SS`, would
  shift the eyebrow caret by one.

  The one case the mirror cannot cover is a single token wider than the whole
  measure, where the break falls inside a word and cannot be a
  whitespace-for-whitespace swap. There the browser breaks the word itself and
  any drift is bounded by that word.

  `placeEditable()` also writes a style property only when its value actually
  changed, so the active element's geometry is not churned on every keystroke.
- **Text layout: two independent settings.** **Align** (Left / Center) and
  **Place** (Bottom / Top / Center), freely combinable. Center/Bottom — the
  default, and what the buttons used to call Original — reproduces the
  existing design exactly, pixel for pixel with before the feature existed.

  Both reference the inset the text box already sits in, `(1200 − 1000) / 2 =
  100px`, as the left edge and as the top safe margin; no new margin is
  invented. *Align: Centre is identical to Original by construction*, since the
  card is already centred — the meaningful distinction is Left. Alignment only
  chooses where a line starts: the gaps inside it are the style's own, never
  stretched, and there is no justification.

  The three blocks are **one composition**. Placement shifts every baseline by
  a single offset, so every internal gap survives untouched — verified
  identical across all nine combinations. The text area runs from the top safe
  margin down to wherever the group's ink bottoms out in the original
  composition, i.e. the logo's existing clearance, so Centre is exactly half
  the Top offset and neither can push text into the logo. The logo is drawn
  from its own unshifted `logoTop` and never moves.

  Auto-sizing keeps the ≤3-line rule, but its vertical limit follows the
  placement: the original bottom-anchored composition still may not cross the
  card's centre, while Top and Centre work above it and are instead bounded by
  the group having to fit the text area. The fit test is on the group's height
  (pre-shift), so it asks "does this fit?" rather than "where was it moved to?".
  Copy that will not fit still warns rather than clipping.

- **The scrim follows the text, with no control of its own.** The gradient is
  there to put contrast behind the type, so it goes wherever Place has put the
  type: **Bottom → the scrim at the bottom** (the reference composition,
  untouched), **Top → the same ramp mirrored to the top**, **Centre → no
  gradient at all**. It is derived, not configured: there is no gradient
  position control to set, and changing Place repaints immediately.

  Centre gets nothing rather than a band across the middle, which would darken
  the whole frame and leave no clear edge anywhere. The consequence is real
  and deliberate: centred text sits on the bare photograph, so a bright or
  busy image will fight it. Top placement has the matching consequence at the
  other end — the lockup sits outside the scrim, on the bare image.

  The Auto colour follows too. `dominantColour()` samples only the band the
  gradient covers, so the sampled band mirrors with it and a top scrim takes
  its colour from the top of the photo. The bottom case's `startY` and
  `H − startY` are left exactly as they were, down to the floating point:
  rewriting them as `height × H` is the same number on paper and one ulp away
  in binary, which is enough to move a rasterised edge and the default card's
  hash.
- **Two text colours for the body, three states for the eyebrow.** The
  headline and dek share one choice — **White `#FFFFFF`** or **Charcoal
  `#363B43`** — and the eyebrow follows them unless it is deliberately set to
  **Blue `#2CC4F1`** or **Red `#CC0E00`**. Two swatch groups in the second
  control row, each square painted in the hex it sets, with the eyebrow's
  Automatic chip showing the colour it is inheriting under a small `A` so it
  cannot be mistaken for a fixed colour.

  Automatic is `null`, not a copy of the body colour, and that is the whole
  mechanism: the eyebrow's colour is resolved as `eyebrowInk || ink` at paint
  time, so an automatic eyebrow cannot fall out of step and an overridden one
  cannot be quietly overwritten when the body changes. `drawLines()` is still
  the only place card type is coloured; the colour now arrives as an argument
  rather than being read from one variable.

  The overlay follows per block — the stage carries the body colour, the
  eyebrow element overrides it on itself — so each caret is the colour of the
  type it sits in. A white caret on a light image is invisible, and the caret
  is the only part of the overlay a writer can see.

  Swatches are **18px, not 20**, and that is measured rather than aesthetic:
  with both groups at 20px the control bar had 11px of slack at 1100px with
  two bubbles loaded, one font-metric shift from wrapping and costing the
  page its one-screen fit. 18px leaves 21px. The suite pins both rows to one
  line at 71/61px and the page at 1244 across three viewports.
- **The contrast note judges each colour against its own blocks**, and it
  treats white differently for a reason worth recording. The body colour is
  measured against the backdrop under the headline and dek, the eyebrow
  against its own line, and whichever falls under WCAG's 3:1 for large text
  is named. On the default card a blue eyebrow measures **1.3:1** and is
  flagged while charcoal body copy at **4.7:1** is not.

  White is exempt *while the gradient is behind it*. The measurement is the
  argument: the scrim exists for white, and the reference design puts white
  over the thin upper part of it at **1.6–1.8:1** — the backdrop behind the
  headline is `(170,200,215)` and only near the very bottom does it reach
  3.7:1. Judging white at 3:1 with the scrim on would open the tool with a
  warning about the design itself, which is the one thing a checker must
  never do. With no scrim — Centre placement, or the gradient switched off —
  white has nothing working for it and is judged like any other colour:
  **1.1:1** on a bright photo, which is the genuinely unreadable case and the
  one this note used to miss. The suite checks the rule in all four
  directions: scrim on silent, scrim off flagged, gradient toggled off on the
  same card flagged, and charcoal there fine at 10.2:1.
- **The gradient is optional, where there is one.** The Gradient checkbox is
  the Colour group's own label, which is what keeps the control bar to one row
  — a sixth group, or a third item in Show, would wrap it and cost the page
  its one-screen fit. Off, the card is the flat photo and the dropper, swatch,
  Strength and Height are disabled; the picked colour is remembered, so
  turning it back on restores exactly what was there. Under Centre the
  checkbox itself is disabled and shows off, because there the absence of a
  gradient is the design rather than something to switch on — but the user's
  own on/off choice is held separately and comes back untouched on the way
  out, so a gradient switched off by hand stays off through Centre and back.
- **Colour is a dropper.** Arm it and click anywhere on the card to take the
  gradient colour from that point; a loupe magnifies the pixels under the cursor
  while you aim, and the chip shows the source hex beside a dot of the colour that
  actually lands on the card. Reset returns to the automatic colour, which is the
  default. A picked colour goes through the same Strength-driven pull toward the
  neutral as the automatic one, so readability holds by default and Strength keeps
  one meaning — at Strength 0 you get the pure pick. Three things this has to get
  right, and each has a test:
  - It samples an offscreen layer holding **only the photo**, drawn through the
    same transform the card uses. The visible canvas is photo + gradient + text
    composited, so sampling that in the lower half would read a colour the
    gradient had already tinted and every further pick would drift greyer.
  - Arming sets `pointer-events: none` on **both** `.edit-layer` and `.edit-text`.
    Setting it on the parent alone does nothing, because a child that re-enables
    it stays hit-testable — and the editable text covers most of the lower half of
    the card, which is exactly where people pick.
  - Pan-drag shares the pointer, so it stands down while armed. One pointer path
    covers both inputs: a desktop click is a down and up in one place and reads as
    click-to-pick, while on touch you drag to aim and lift to commit.

  Esc or a second click on the button cancels. There is no keyboard picking —
  a point on a photograph is not a keyboard target — so the button and reset are
  focusable and the automatic colour remains the keyboard-reachable default.
- Canvas type uses `'Source Sans 3 Canvas'`, self-hosted at
  `assets/fonts/SourceSans3-Variable-latin.woff2` (one variable file covers both
  weights). Canvas text must not depend on a runtime font fetch — a fallback would
  silently export off-brand type — which is why Mada is self-hosted too. The UI's
  Google-hosted Source Sans 3 is a separate family and is unaffected.
- The white lockup at `assets/logo-white.png` is `logo.png` with every opaque
  pixel painted white; the arc's ring gaps are already transparent, so they survive.
- **Two lockups, white or black, chosen from a preview of the asset itself.**
  The chip holds the real PNG in an `<img>` on the backdrop that makes it
  legible — dark behind the white mark, light behind the black — so the
  control shows what it sets. White is the default and the default card is
  unchanged.

  `assets/logo-black.png` is the official black artwork, pre-sized, and the
  reasons are measured. As supplied it is **11723×1671 — 19.6 megapixels,
  ~75 MB decoded — and drawing it into the card's 247×34 box costs 136ms per
  render**, against a budget of about 37ms for a keystroke; it also carries
  transparent padding the white file does not (191px right, 55 top and
  bottom), so dropped into the same box the mark would sit shifted and ~1.6%
  small. `assets/logo-black.build.py` is the whole transformation: crop to
  the alpha bounding box, scale to 720 wide with Lanczos on premultiplied
  alpha, and bottom-align in a transparent 720×98 canvas. Nothing is redrawn,
  recoloured or approximated.

  The artwork is 0.55% wider in proportion than the white file (7.3876
  against 7.3469), so fitting 720 wide leaves 97 rows in a 98-row canvas.
  Centring would round half a pixel either way — both measured 0.50px off
  white's centroid — so it is bottom-aligned, because the lockup is anchored
  on the card's bottom margin and that is the edge the eye lines up. The cost
  of pre-sizing is 36.3 dB against an exact area-average versus 34.5 dB, on a
  mark 34px tall.

  Both files being 720×98 is what makes the switch safe: `logoRect()` returns
  the identical box either way, so the dek gap and the bubble guard that both
  read it cannot move. The suite checks that, checks the two alpha
  silhouettes overlap (IoU 0.966 — enough to catch a wrong or redrawn file
  dropped in later), and checks that switching changes **zero** pixels
  outside the lockup's own rect.
- **The page is laid out for one screen.** Image, Colour, Strength, Height and the
  Show toggles share a single control bar above the card, File name and Download
  sit on one row directly beneath it, and the vertical rhythm is tightened against
  the shared sheet — page-locally, in `social-templates/social-card/style.css`, so
  no other tool's spacing moves. The page measures 1171px tall at 1440px wide,
  down from 1804px. The only line under the card is the edit hint; the size
  readout is gone and the note below the card now appears solely to carry the
  too-long-copy warning.

More tools will be added to the toolbox over time, linked from the home page (`/index.html`).

  **The Carousel Builder workspace.** The tool is a carousel of cards now,
  laid out the way the wireframe asks: the style selector across the top with
  all five styles, the cards down the left, the card being edited in the
  middle, its toolbar on the right, file name and download beneath the canvas.

  None of the card was rebuilt to get there. `app.js` binds 36 element **ids**
  and one class and nothing about where they sit, and its asset paths resolve
  the same from any tool folder — so the workspace page lays those ids out
  differently and loads the same engine. The default card still renders to
  `a14fcf56d18e9ea3`, pixel for pixel what it was before the workspace
  existed, which is the measurement that says the card survived the move.

  **One engine, many cards.** A page can hold exactly one live instance of the
  card, because it binds ids; so a second card is not a second renderer but a
  second state object. `getState()` / `setState()` move a whole card document
  — text, placement, typeset, colours, gradient, logo, the background photo
  and both bubbles, as the decoded images they already are — in and out of the
  one engine, driving the setters that already existed rather than writing
  behind them. The visible consequence: the centre canvas is the only live
  card and a thumbnail is the last frame its card rendered, refreshed from a
  `window.__cardRendered` hook rather than by polling.

  **Deleting a card.** Each thumbnail carries a quiet trash control in its
  top-right corner — always present rather than appearing on hover, because
  there is no hover on a touch screen and a control nobody can find is worse
  than a quiet one. It deletes **that** card: the button carries a card id,
  not a position, since the list shifts under those buttons every time one is
  used and an index would delete whichever card had moved into the slot.

  One click asks rather than deletes, with the question sitting on the card
  it concerns, so there is no doubt which one is about to go; Escape or a
  click anywhere outside takes it back. A native `confirm()` was not used: it
  blocks the page, cannot be styled, and sits outside the document a test can
  drive. After a deletion the rail offers *Undo*, which restores the card at
  its own position and selects it so what came back is visible. The offer
  stands until the next add, delete or undo rather than for a number of
  seconds — a timer would make whether you can undo depend on how fast you
  read.

  Deleting an **unselected** card never touches the engine, because the live
  card holds edits newer than its last snapshot and reloading it would throw
  them away. Deleting the **selected** card snapshots it first, for the same
  reason in reverse — without that, undo brings back the card as it was at
  its last snapshot and silently drops everything typed since — and hands the
  slot to the next card along, or to the last one when the end went.

  **The last card can go too.** There is no floor: deleting it empties the
  carousel and the workspace falls back to a blank template rather than an
  error. The rail says *No cards yet* and still offers Add card, the style
  selector is untouched, and the canvas shows the template with its
  placeholders — no text, no photo, no bubbles, the white lockup, default
  gradient and placement, nothing at all of the card that went, which the
  suite checks field by field and then again on the rendered pixels. The
  deletion is still undoable. From there, typing adopts the blank document as
  Card 1 and keeps what was typed, and choosing a style creates a card;
  `Add card` still hands over the template's sample copy exactly as it always
  has. Internally `current` is `-1` while empty, so every path that reaches
  for `cards[current]` guards on it.

  **The toolbar is a slot, not a grab-bag.** Each style registers its own
  panel and the selected style mounts one; Headline's panel is the existing
  controls, moved into the column. The other four styles are in the selector
  from the start — so the workspace is never rearranged to make room — and are
  disabled with the phase that brings them, rather than faked with a
  placeholder layout that would be thrown away.

  **The Quote card.** The second working style, and a second *layout* rather
  than a second engine: `cardStyle` chooses which blocks a card has, every
  layout returns the list of blocks it draws, and `render()`, the overlay, the
  bubble keep-out and the contrast note all walk that list instead of naming
  eyebrow, headline and dek. The default headline card still hashes
  `a14fcf56d18e9ea3` and exports `dadee5dc637029f2`, which is what says the
  refactor cost it nothing.

  Its geometry is measured off the supplied reference, not estimated. That
  file is 1200×1500, so its pixels are canvas pixels: the four quote lines sit
  on baselines 1064 / 1129 / 1194 / 1259 — a pitch of **exactly 65**, which
  confirms the type panel's `SANS L QUOTE 65/100` — the source on 1318, the
  caption on 1367 and the lockup at 1417, the headline card's own. The measure
  is **1040**, not the headline's 1000: the widest reference line inks 1024px
  with no quote mark on it. The weights were measured the same way — Black at
  tracking 0.04 puts `FIRST LAST` at 200.8px against the reference's 202 and
  the caption line at 464.7 against 463, where Bold reaches 197.5 and 456.8 at
  best — so all three blocks are Black, which is what the type panel's own
  samples show.

  **The quote sizes itself, by the headline's rule.** The largest size from 90
  down to 65 that reaches at most three lines and keeps the block below the
  card's centre. The line gate is what makes it reproduce the design: with no
  gate the sweep stops at 89, where the reference copy runs to six lines that
  technically still clear the half-way mark; at a four-line gate it stops at
  68. At three, copy that cannot reach three lines anywhere in the range — the
  reference's own included — falls through to the floor and is set at 65 in
  four lines, which *is* the reference card, exactly as the headline arrives
  at its own four-line reference. 65 is a hard floor: a quote too long for the
  card warns rather than shrinking further. The source and the caption keep
  38 and 30 at every quote size, and hiding the caption drops the source into
  its clearance above the lockup rather than leaving a hole.

  A featured quote is set in quotation marks, so one committed without them is
  enclosed in them — on blur and before an export, where the punctuation
  tidy-up already runs, never while typing, because adding characters mid-edit
  would break the map between the overlay's offsets and the canvas's glyphs.

  The quote toolbar is the shared controls — image, logo, gradient, type
  colour, alignment, placement — plus its own three switches. No eyebrow, no
  dek, no eyebrow colour and no font menu. Place is shared because both
  working styles have one: the quote stack is built bottom-anchored against
  the lockup and then moved as one, Top landing its ink on the safe margin
  and Centre halving that, with the lockup staying put and the gradient
  following Place as it always has. Shared controls
  live in a panel of their own, above the style's, so that every style reaches
  the engine's single set of element ids instead of a second Logo control
  being wired beside the first.

  **Hanging punctuation.** A line that opens with a quotation mark is
  optically indented — the mark carries less weight than a letter and still
  takes its full advance — so the mark hangs outside the block. Left-aligned,
  the whole advance comes off and the first *letter* lands on the box edge,
  flush with the lines below; centred, half comes off, because there the
  block's edge is the centre axis and half is what puts the body's optical
  centre on the card's. The amount is measured in place — the line's width
  less the line without its first character — so the kerning between the mark
  and the letter after it is in the number: 34.45px before an `A` at 65px,
  where the glyph measured alone is 38.35.

  The overlay mirrors it with one `text-indent`, which works for both
  alignments because Chromium moves a centred first line by half the indent
  and a left-aligned one by all of it — the same ratio as the two canvas
  shifts, so the caret stays on the glyphs. Only opening marks hang: CSS can
  shift a first line and not a last one, so correcting a closing mark would
  put the caret about half a character off on every multi-line quote's last
  line. Wrapping is untouched, so nothing re-breaks.

  **The Text card.** The third layout: a display headline over Source Sans 3
  Regular body copy, centred or left-aligned. The headline is set in either
  committed family — Libre Bodoni Bold or Source Sans 3 Black — at the
  panel's own 100/114 either way, so choosing a font changes the face and
  nothing else about the composition. Both blocks are optional: a card can be
  a headline alone or body copy alone, and because the stack is top-anchored
  the block that is left starts on the card's top margin. Measured off the supplied reference — a composite about 130px
  per card, so margins to ±9 and sizes confirmed by pitch: headline 111
  against the panel's 100/114, body 65 against its 65/100, background
  **#FFF6EA** — though the card ships on the toolbox's one background, the
  pale blue the headline and quote cards show with no photo, so that a
  carousel of mixed cards reads as one set — ink rgb(54,59,67) which is the
  Charcoal already here, and the lockup at its own 1422, dark. The headline's ink top is 231 on
  all three of the reference's text cards *including the short one*, which
  leaves its white space at the bottom — so the block is top-anchored, and a
  short card does not float in the middle of the page.

  Fitting is its own, not the quote card's: both blocks start at the panel's
  sizes, the body steps 65→52 first so the headline stays dominant, then the
  headline 100→85, and then the card says the copy is too long rather than
  shrinking it away. Copy that cannot fit even at the floor is answered in two
  layouts rather than thirty, because that is someone mid-sentence in a long
  piece — measured, the full walk cost 15.3ms a render against a ~37ms budget.

  **The Enter key is the editor's, not the browser's.** One press is a soft
  line break — the next line, at the ordinary line height. A second press
  promotes that break to a paragraph, with the 27px gap and *without* the
  blank line a browser would leave behind. Shift+Enter is always a soft
  break, and Enter where there is nothing to break does nothing, so the key
  cannot be used to pile up empty lines. A paste keeps the structure it
  carries: a blank line is a paragraph, a single newline a soft break.

  The body is the one block the overlay wraps for itself, so the canvas has
  to put its lines exactly where CSS put the browser's — otherwise the caret
  drifts off the glyphs. The break is stored as a real newline **character**,
  not a `<br>`, because every offset in this engine — the caret, the
  proofreader's corrections, the per-character emphasis flags — counts
  characters, and an element counts none. One measurement shapes the rest of
  it: under `pre-wrap` a break at the very end of a block renders no line at
  all (`"a\n"` is one line box, `"a\n\n"` is two), so the editor writes a
  second one behind the caret to give the new line something to be, and the
  canvas drops exactly the same trailing break CSS drops.

  Three measured divergences were behind the gaps, skipped lines and jumping
  text: a hard break was read as a space, so the canvas drew one line where
  the browser drew two; `<div><br></div>` was counted twice, so a blank line
  cost an extra line; and Chrome leaves the *first* paragraph as bare text at
  the root, where the `div + div` gap never applies, so the canvas added 27px
  the browser did not. A normalising pass now gives both engines the same
  shape to read, and the suite asserts the offset between drawn baselines and
  the browser's line boxes is the same for every line — a constant offset is
  the two engines agreeing; a varying one is the bug.

  **The lockup has a protected zone, and the floor above it is hard.** One
  function decides that line, and the fitting sweep, the renderer and the
  warning all read it, so the card cannot warn about copy it still drew. The
  type steps down within its approved sizes first — body 65→52, then the
  headline 100→85 — and at the floor of that the next edit is *refused*:
  typing, a break or a paste that would cross the line changes nothing, not
  one pixel, and a red **⚠ Shorten text.** appears below the card, where it
  cannot reach the JPG. Nothing is truncated, rewritten or lost; deleting
  always works, and the warning clears itself as soon as the copy fits. A
  card loaded with more copy than fits is not an edit and is not refused —
  there the clip is what keeps it off the mark, and the download asks before
  writing a file that is missing some.

  **An empty block holds its own place.** The placeholder a writer clicks is
  reserved as its *own* number of lines rather than one: at display size
  "Click to add a headline" takes two in the box, and reserving one put the
  body's placeholder on top of it. The reserved lines are blank, so the
  canvas still draws nothing.

  **Bold and italic, on every card.** One pair of buttons, in the shared
  half of the toolbar, acting on whichever block is being edited — the
  browser's selection belongs to exactly one of them. The browser owns the
  markup and the canvas reads it: paragraphs plus one style flag per
  character, which is what keeps wrapping, breaking and the hang working on
  indices exactly as before. Emphasis survives anywhere; paragraphs only in
  the body, which is the one block that declares them. The italic is drawn,
  not slanted — the self-hosted Source Sans 3 carries weight but not slope,
  so the italic subset of the same release is committed beside the roman,
  and the test proves it the only way that is not an opinion: a drawn italic
  measures differently from the roman, a synthetic oblique measures
  identically.

  **The buttons offer what the faces hold, and say so when they do not.**
  Bold is the heaviest weight at or above 700 that the family has and never
  lighter than the block's own, so a Source Sans 3 Black headline — already
  at 900 — cannot be bolded, and Libre Bodoni, which is committed as a roman
  only, cannot be italicised. In both cases the button is disabled with a
  title that explains why, rather than quietly setting the type lighter or
  drawing a slant no designer cut. Where nothing is being edited, both are
  off: aiming them at a block the writer did not choose would be a guess.

  A card that nobody has emphasised hands the canvas no flags at all, which
  is deliberate: it takes the single-font path it always took, which is what
  leaves the default card's pixels and exported bytes byte-identical.
  Formatting is part of the card, so the document carries each block's
  markup and a card keeps its own through every switch of the rail and into
  the exported JPG.

  The body is also the one block the overlay wraps for itself, and that
  follows from the same decision: its paragraphs are `<div>`s whose CSS
  margin carries the 27px paragraph gap, so CSS must do the laying out — and
  for the caret to land on the glyphs the canvas's breaks have to be the ones
  CSS makes. Hence tracking 0, the face's own word advance, and the editorial
  break pass on the headline only. Checked by hit-test rather than by
  reasoning: a point over a glyph on the first, fourth and last lines resolves
  to within a character of it.

  **A style button previews; it never converts the selected card.** A quote
  card and a headline card do not hold the same copy, so changing a card's
  style in place would either throw work away or leave fields behind that the
  new layout cannot show. The template a new card starts from comes from the
  engine, `blankDoc(style)`, rather than from a list of fields the workspace
  kept — that list is exactly what goes stale when a field is added to a card.

  **Provisional cards.** A card is in the carousel only once it has been kept
  on purpose. `cards[]` holds the committed ones; `temp` holds the single
  provisional card, and is non-null exactly when `current === -1` — the state
  the workspace already had for the blank template, which is why this fits
  rather than being bolted on. Clicking a style starts one, clicking a
  different style swaps it where it stands, and clicking the same style again
  does nothing, so no amount of exploring fills the rail. It shows in the rail
  as a dashed slot with a semi-transparent **+** and no number, because it has
  no place in the carousel yet. The workspace opens on one: a session should
  not begin with a card nobody asked for.

  Two things commit it: the plus, for keeping a blank card to fill in later,
  and the first edit. Committing is one-way — typing a character and deleting
  it again does not hand the card back. Selecting a committed thumbnail simply
  drops the preview, which costs nothing, because anything done to it would
  already have committed it. The rail's `+ Add card`, with a preview live,
  keeps *that* card rather than adding a second blank beside it.

  **"Started working on it" is one comparison, not a list of listeners.**
  `signature()` flattens the state the engine already hands back, and
  `maybeCommit()` compares it against the signature taken when the provisional
  card began — on the same debounced `window.__cardRendered` hook that
  refreshes thumbnails. One mechanism therefore catches typing, an upload, a
  bubble, a colour, the logo, a gradient slider, alignment, placement, the
  show toggles and the proofreader's Accept, including controls a
  hand-written list would miss and anything added to the card later. Renders
  that are not edits — a font landing, a resize, a selection — leave the
  signature identical, so they commit nothing.

  **The toolbar fits beside the card.** It held 840px of controls in 630px of
  column at 1440×900, so Bubbles and the swatches sat below the fold. Two
  measurements decided the fix: **209 of those 840 pixels were spacing** — a
  12px gap between each of twelve groups, the panel's padding, a divider and
  the title — and the centre column had **322px of slack**, because the card
  is capped by the height left on screen rather than by width. So the column
  went from 286px to 360px and the controls pair two abreast, instead of
  anything getting smaller.

  **The six rows.** The arrangement itself is a supplied reference: Image |
  Logo; Gradient with Strength over Height beside it; Font alone; Text |
  Align | Place; Show | Eyebrow; Bubbles across the width — on **one**
  surface rather than a box per panel. Getting there took the slot itself
  becoming the grid, because those rows interleave the shared controls with
  the selected style's own: Font sits between the gradient sliders and the
  Text row, Place beside Text and Align, so two stacked panels cannot express
  it. The panels are `display: contents` inside a 24-column grid and their
  groups are placed by an `order` and a span.

  Twenty-four columns is the smallest count that fits the reference's
  proportions against what the controls actually render at in the 338px the
  column gives: upload slot 211, logo chips 109, gradient colour row 144,
  font select 144, Text 41, Align 98, Place 160, Show 136, Eyebrow 64. At
  twelve, Logo gets 1.7px of slack; at twenty-four it gets a 125px cell and
  Place a 169px one.

  One trap, recorded because it cost a cycle: each row's first group declares
  `grid-column: 1 / span n`. A span alone is not enough — sparse auto-placement
  still fills **forward along the current row**, which put Text and Align in
  the empty half of the Font row. Asking for column 1 sends an item to the
  next row where column 1 is free.

  Content is **464px** of the 492 the column has at 1440×900, so the toolbar
  never scrolls there, and the card is still 504×630 at 1440×900 and 424×530
  at 1100×800 — unchanged, as the slack predicted. The cost of `order` is
  that Font moves visually without moving in the DOM, so tabbing reaches it
  out of visual sequence; the shared panel's groups are in source order the
  way the grid lays them out, so Font is the only one.

  Two things were overflowing by a few pixels and are worth knowing about,
  because both look like sloppy sizing and neither is: a range input carries
  2px of UA margin on each side, so `width: 100%` overflows its column by 4;
  and `.layout-panel .segmented button` has exactly the same specificity as
  `.card-tools .segmented button` and is declared later in the file, so the
  Place padding needs the extra class — `.card-tools .tools-slot .segmented
  button` — to take effect.

  Below 1040px the columns stack and the toolbar runs full width. On
  a window too short for the panel, it scrolls inside its own column — the
  suite checks that the last control is still reachable rather than clipped.

  **What replaced the one-screen rule.** The page used to be pinned at 1244px
  tall with two control rows at 71/61px on one line; that described the bar
  this workspace removes. In its place: at 1440×900 the card holds its 4:5
  aspect and the download row stays on screen, the rail and the toolbar scroll
  inside themselves, and the card's width is capped by the height left over
  (`(100vh − 270px) × 0.8`, the 270 measured, not guessed). Below **1040px**
  the three columns stack — and that breakpoint is load-bearing rather than
  polish: without it the style bar overlaps the card at phone widths, and a
  click on the card's top-left corner lands on a style button. The editing
  suite found that at 420px.

  **Image bubbles.** Up to two circular photo bubbles can be dropped on the
  card. The geometry is measured off the supplied reference, not estimated:
  outer diameter **433px**, a **5.5px** pure white ring and so a **422px**
  photo aperture, with no shadow — a circle fit to the reference's ring gave
  a radius SD of 0.67px, and the rendered card reproduces 433.0 / 421.1 / 5.9
  by the same 50%-luminance method.

  A bubble is the same four-field record as the background photo
  (`img`, `scaleMultiplier`, `panX`, `panY`) plus a centre, so
  `panelImageMetrics` and `drawPanelImage` drive it unchanged — cover fit,
  zoom, and pan clamped so no edge can be revealed. The image is cover-fitted
  to the **outer** square rather than the aperture, so it covers every pixel
  the clip can expose and nothing bleeds through the ring's inner edge. The
  decoded image is kept at natural size for its whole life, so twenty zoom
  steps and one zoom step to the same value export byte for byte.

  **The ring is a disc under the photo, not a stroke over it.** It began as
  the obvious construction: clip the photo at the outer radius, stroke 5.5px
  of white over its last few pixels. That composites the boundary pixel
  twice. The clip leaves it part photo and part background, then the stroke's
  own antialiasing lays only partial white on top, so a fraction of the photo
  survives *outside* the white — and where the photo is dark it reads as a
  grey halo. Measured on a near-black photo against the flat light blue
  background: 359 pixels in the annulus below the background level, the worst
  **61 levels** down on one bubble and **76** on the other, and the ring
  itself eaten back to **4.54px** of its 5.5. Filling a solid white disc at
  216.5 first and clipping the photo to the 211px aperture means the only
  thing that ever meets the background is white. The fringe goes to zero
  pixels, the ring measures **5.43px** against the reference's own 5.79, and
  the photo inside the aperture is byte for byte what it was — the fix is at
  the edge and nowhere else.

  **Downscaling is one pass, deliberately.** A progressive halving pre-pass is
  the usual advice for large reductions, and measured here it is the wrong
  advice: against a sine chirp at the bubble's own 3.7:1 ratio it loses
  contrast *below* Nyquist, where the real detail is — 0.93 → 0.89 at a 6.5px
  output period, 0.84 → 0.73 at 3.25px. The browser's own resampler, given
  the decoded original in a single `drawImage`, keeps more. `imageSmoothing`
  stays `high`, and it is set inside the bubble's `save()` so the background
  photo's resampling is untouched.

  **Export quality is 1, for colour rather than for bytes.** Chrome's canvas
  JPEG encoder subsamples colour 4:2:0 at every quality below 1 — readable in
  the file's own SOF sampling factors, `2x2 1x1 1x1` up to 0.99 and
  `1x1 1x1 1x1` at 1 — so chroma detail is capped however high the quality
  goes. Measured against the canvas the export is made from: chroma error
  35.6 dB at 0.92, still 36.3 dB at 0.99, then 54.6 dB at 1. Inside a bubble
  the whole error goes **31.9 → 50.3 dB**, which is the difference between a
  photograph that has been through a visible lossy pass and one that has not,
  and it shows most where colour carries the detail — skin, lips, eyes. The
  cost is about 4.5x the file: 112 KB → 522 KB for a card with no photo,
  180 → 812 KB with one bubble, 545 KB → 2.3 MB for a background photo and
  two bubbles.

  Bubbles draw above the background and the gradient and **below all type and
  the lockup**, so neither can be covered by construction rather than by
  guard arithmetic. With no bubble added the draw call is two null checks, and
  the default card's pixels are unchanged.

  **Guard rails.** Four, all hard. The card edges hold the centre inside
  276.5–923.5 × 276.5–1223.5, a 60px inset. The lockup and every line of
  type need 40px of clearance; the two bubbles stay 449px apart, centre to
  centre. 40px is measured, not guessed: a bubble over the lockup's x-range
  bottoms out at `1417 − 40 − 216.5 = 1160.5`, which is exactly the reference's own
  left-bubble centre, and the design's dek-to-logo air (~74.5px ink to top)
  corroborates the range from the other side. A blocked bubble is pushed
  straight back out of whatever it touches by the shortest distance, so it
  hugs the boundary instead of sticking, and the restricted zones show as
  dashed outlines while dragging.

  **Why the inset is 60 and not 100.** It began as the text column's own 100px,
  which is where the reference's left bubble sits — but the two are different
  ideas, and with centred text they conflict. A bubble needs its 433px plus
  40px of clearance either side, and centred copy splits the card into bands
  that are just too short. Counting legal centres on an 8px grid over a default
  centred card: **at 100 there are none at all**, so the bubble cannot move and
  reads as stuck behind the type; at 80 there are 3 and at 75 there are 4, all
  in a sliver below. 60 is the largest inset that opens room on both sides —
  18 above and 15 below — and it still keeps the whole ring 60px clear of every
  edge. A test pins the both-sides count so the number cannot drift back up.

  Crossing the type was never a drag-model problem: `onBubbleMove` hands
  `placeBubble` the pointer's absolute position rather than an increment, so a
  bubble jumps to the far side the moment a legal centre exists there. It had
  nowhere to land, not no way to travel.

  The text guard works from `textBoxes()`, which derives a rect per line from
  the same `measureLine` and `metrics` the renderer uses — so a short line
  really does leave room beside it. Vertical extents come from the style's
  ascent and descent rather than the line's own ink, or the boundary would
  jump 20px whenever a line happened to be all lowercase. Text always wins:
  when copy grows into a placed bubble the bubble slides to the nearest legal
  centre and says so. Nothing in `layout()` reads the bubbles, so a bubble can
  never move a baseline, a line break or the chosen size — asserted by
  comparing the whole layout object with zero, one and two bubbles.

  **Chrome is an SVG over the canvas, not canvas drawing.** Selection rings
  and keep-out guides therefore cannot reach `toDataURL` — no export flag and
  no change to the download handler — and a hit circle sits above the editable
  layer, so a click on a bubble is never swallowed by the contenteditable
  while the existing eyedropper and background-pan handlers keep working
  untouched. The hit circles are created once per bubble and only have their
  attributes updated: rebuilding them each render dropped keyboard focus
  between two arrow presses and tore up the pointer capture holding a drag
  together.

  Drag a bubble to move it; click a selected bubble, or double-click, to enter
  adjust mode, where dragging pans the photo inside the fixed frame and the
  wheel zooms. Shift+drag pans without entering the mode. The wheel is only
  trapped in adjust mode, because at 420px the page genuinely needs to scroll.
  Arrows nudge 1px and 10px, Enter toggles adjust, Delete removes, Escape
  steps back out. Two consequences worth knowing: the dropper samples the
  background photo only, so clicking "on" a bubble picks what is behind it
  (correct — the gradient is a property of the background), and type sitting
  under a bubble cannot be clicked to edit, though Tab still reaches it.

## Social placements

A card is drawn once and then shown by a platform in a frame of some other
shape. `assets/safe-areas.js` says where each placement **cuts** one, in the
card's own coordinates, and it exists for a single caller: the Cooking Club
corner.

That corner is the fix for the fault that prompted all of this. The lockup's
ink began 20px from the card's left edge; the Instagram profile grid draws a
4:5 card at 3:4, keeping the full height and taking 37.5px off each side, so
17.5px of the official mark was cut off in the grid on both cards that draw
the coral corner. `card-core.js` now places the lockup against
`visible('ig-grid', W, H).x0` instead, which is what makes its 58 and its
390-leg triangle say *why* they are what they are rather than carrying a
copied 37.5.

- **The crop is derived, never typed.** `visible()` is a centre crop to the
  placement's aspect computed from the card's own size, so the same table is
  right for any shape. The grid's 3:4 is portrait, so a 4:5 card and a square
  card both lose their sides; only a card taller than 3:4 loses its top and
  bottom. The suite checks both branches.
- **There is no placement control on screen, by request.** An earlier version
  added one — a dropdown, a guides checkbox, dimmed crop bands over the
  canvas, a crop preview and a question before a download — and it was
  removed whole, along with the module's `safe()`, `check()` and `warning()`
  and the Reels and Stories entries that only those used. It is in the git
  history if it is ever wanted back. The card itself was never touched by it:
  removing it left every recorded hash and all six default exports
  byte-identical.
- **The protection that remains is structural**, which is the kind that
  cannot be forgotten: the corner is placed against the crop, so the lockup
  clears the grid on every card that draws one, with nothing to switch on.

## Proofreading

A Word-style checker built into every tool that takes copy: red squiggles for
spelling, blue for grammar, purple for punctuation, a popup with the
explanation and a one-click fix, and a counter that collapses to nothing when
the copy is clean. `assets/proofreader.js` is the engine (pure, no DOM),
`assets/proofread-ui.js` the interface, `assets/proofread.css` the marks.

**The dictionary** is SCOWL's hunspell `en`, 49,568 stems expanded through 59
suffix and 14 prefix rule groups into **123,778 inflected forms**. It is
front-coded — each line gives the number of characters it shares with the line
before — which takes it from 1.19MB to 582KB on disk and **195KB over the
wire**, with a six-line decoder. It is fetched on the first focus of a text
field, so a page nobody types on downloads nothing, and if the fetch fails
spelling stands down while the grammar and punctuation rules, which need no
dictionary, carry on. SCOWL's licence is committed beside the data as it
requires. `assets/dictionary/today-terms.txt` carries the names the general
dictionary lacks and ships to the whole team; "Add to dictionary" saves to the
browser on top of it.

**Suggestions** are ranked by frequency first, then by the cost of the slip:
leaving a letter out is much the commonest mistake, so restoring one outranks
changing one. That ordering is what makes `wich` give `which` before `with`.
The affix file's REP table of phonetic confusions is priced as a cheaper
substitution rather than an override — as a flat discount it put `wish` first
instead. Candidates are generated only when a popup opens, never while typing;
the typing pass is a set lookup per word and runs in 0.10ms on a 400-character
headline.

**Registers.** Headlines and eyebrows are deliberate fragments, so the
sentence-level rules (terminal punctuation, sentence capitals, comma splices)
run only on prose fields — in practice the Social Card's dek. Everything else
is display copy.

**Left out on purpose**, rather than faked: sentence fragments (they are the
product here), general run-on and missing-comma detection, general
subject–verb agreement beyond closed-class pronouns, and "awkward phrasing".
None can be made precise without a parser. Straight quotes, `...` and `--` are
not flagged either, because the punctuation converter fixes them a moment
later — flagging them would be nagging about the toolbox's own pending work.

**Three false positives found by testing against real copy**, each of which
would have made the tool worse than nothing. Every contraction in finished
copy was flagged, because the toolbox writes curly apostrophes and the
dictionary stores straight ones; the two are now folded together before
lookup. Conversational clipped forms — `goin’`, `talkin’`, `y’all`, `ok` —
were flagged, so a word ending in "in" whose "-ing" form is known is now
accepted, while nonsense still is not. And an accepted fix inherited the wrong
case, turning "Their is" into "there is".

**Marks never touch the edited text.** They are drawn from `Range` rects into
a separate layer, so they cannot move a caret or a selection, and they cannot
reach an export: on the Social Card the layer is DOM rather than canvas, and
on the Calendar it is a sibling of the artboard, outside the subtree the
export clones into its `foreignObject`. Accepting a correction changes the
text's length, which the Social Card's typing path forbids, so it commits the
way the blur tidy-up does — write the block, put the caret after the
replacement, repaint.

The browser's own spellcheck is switched off wherever the checker runs. On the
Social Card it was painting squiggles under text that is transparent, with the
real glyphs on the canvas carrying none; the Calendar was forcing it on for all
72 of its editable nodes.

## Punctuation and typography

Straight quotation marks, double hyphens and three-period ellipses must never
reach a finished graphic. The full standard is recorded in `CLAUDE.md`; the
mechanism is `assets/smart-punctuation.js`, a single shared converter loaded by
every tool that places free text on an image: the Social Card (eyebrow,
headline, dek), Word Explain (the word) and the Challenge Calendar (band title,
day label, day fills). The other three tools take only a filename, which never
appears on the image.

It exposes `window.smartPunctuation(text)` and, for the pre-delivery proofread,
`smartPunctuation.findStraight(text)`.

- Three or more periods become `…`.
- Ranges become an en dash: `2025-2026`, `Monday-Friday`, `9 a.m.-5 p.m.`
- `--`, and a hyphen standing alone between words, become an em dash, set
  closed up with no surrounding spaces, per American editorial style.
- `"` and `'` become curly by context. An apostrophe between or after
  alphanumerics is `’`; at the start of a word it is `’` before digits
  (`’90s`) or a known elision (`’n`, `’tis`, `’em`, `’cause`, `’round`,
  `’til`) and an opening `‘` otherwise.
- Hyphens are otherwise left alone: `award-winning`, `behind-the-scenes` and
  `first-ever` keep theirs.

**Rule order is load-bearing.** The en-dash range rule runs before the
spaced-hyphen em-dash rule. Reversed, `9 a.m. - 5 p.m.` turns into an em dash
before the range rule ever sees it. The `--` substitution also leaves its
surrounding spaces behind, so a closing pass strips literal spaces either side
of an em dash — literal spaces only, because a newline there is a line break the
Social Card depends on.

Conversion runs on **paste** and on **blur**, not on every keystroke: it reuses
the commit-on-blur that already normalises whitespace, so no new
caret-shifting logic enters the editor. Straight quotes are visible while you
type a block and turn curly when you click away. The Social Card's Download
handler also commits any still-focused block and re-renders before reading the
canvas, so an export cannot carry straight punctuation even if blur has not
fired. The converter is idempotent by construction and by test, since it runs
again on every blur.

Known limits: `5'10"` becomes `5’10”`, not the primes `5′10″` — primes are outside
the stated standard and are not invented here. Quote direction is contextual
rather than parsed, so something unusual may still need a manual fix. And a
hyphen used as a deliberate separator between words becomes an em dash, because
a spaced hyphen between words is exactly the incorrect form the standard names.

## Design system

Shared in `assets/toolbox.css` and used by every page.

- **Type**: Libre Bodoni (`--font-display`) for display italic on the cards;
  Source Sans 3 (`--font-ui`) for all functional UI. Both load
  from Google Fonts. Mada stays self-hosted and is reserved for the Word
  template's canvas output, where a runtime font failure would corrupt the export.
- **Header**: `.app-header` — the Artkit bar, and the whole header, on every
  page: the ARTKIT lockup and the way home at the left, Export hard right
  where there is something to export, and nothing between them. 58px deep
  everywhere, which is what the card workspaces' height budget is measured
  against. The bar's centre slot (a template's name, or **‹ back**), the
  lavender `.brand-band` and the `.page-intro` line under it were all removed
  by request; the lockup's own alt text is each page's `<h1>`. Content clears
  the bar through `.app-header + .page-shell, .app-header + .tool-main`.
- **Cards**: `.category-card` is the envelope used on the home page (tinted body,
  saturated flap cut with `clip-path`); `.template-tile` is the flat square used
  on category pages. Fill and label ink are paired by the `.fill-*` classes.
- **Centering**: `.card-grid` is flex-wrap with `justify-content: center`, not an
  auto-fit grid. An auto-fit grid leaves a short final row stretched or
  left-aligned; flex keeps a trailing row of one or two tiles genuinely centered.
- **Cache busting**: every local stylesheet *and script* carries the same
  `?v=` number, bumped together on release. Versioning only the CSS once left
  the Tease Image Branding Kit serving new HTML against a cached older
  `app.js`: its new Layout buttons rendered but had no handlers, so they did
  nothing, silently, with no console error. Bump every asset or none.
- **Card labels**: white Source Sans 3 Black (900) on every fill, per brand
  direction. White on the lighter fills (blue-500, amber-500) sits below the
  WCAG AA ratio; that is a deliberate brand call, not an oversight.
- **Contrast elsewhere**: body and control text all meet AA. Selected controls
  use `--purple-500` rather than red, because white on red-500 is 3.2:1 — fine
  for the large Download button, not for a 14px control label.
- **Header sizing**: the bar is sized by the lockup (26px) against
  `.app-header-inner`'s `min-height: 58px`, which is what holds the home
  page's bar — the lockup is all it carries — to the same depth as a bar with
  a 36px Export button in it.

## Brands

`social-templates/social-card/app.js` renders three workspaces from one file.
A page sets `window.__brand` before the engine loads; with no record every
expression is the literal it replaced, so the TODAY cards are byte-identical.

A **brand** owns the faces, the gradient's target palette, the lockup and the
meme caption boxes — and no geometry: see
`social-templates/jenna-sheinelle/brand.js`.

A **workspace** owns less again. `social-templates/franchises/brand.js` names
a drawer and the one card type the page offers, declares no faces and no
palette, and is the whole of what makes Franchises a separate page.

`CLAUDE.md` has what each number was measured against.

## Palette

Shared color palette and tokens live in `assets/toolbox.css` (`:root`), documented in `docs/color-palette.md`.
