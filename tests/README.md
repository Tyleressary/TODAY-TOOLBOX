# Tests

Plain Node scripts driving a real Chromium through Playwright. No runner, no
build step, no config — the same rules as the rest of the toolbox.

They were kept outside the repository until a temporary directory was cleared
and took every one of them with it. They live here now.

## Running them

Serve the repository and point a script at it:

```sh
cd /path/to/TODAY-TOOLBOX
python3 -m http.server 8000 &
node tests/artkit-ui.js
node tests/card-invariants.js
node tests/card-delete.js
node tests/card-quote.js
node tests/card-temp.js
node tests/card-text.js
node tests/card-wrapping.js
node tests/card-list.js
node tests/card-logo.js
node tests/card-background.js
node tests/card-meme.js
node tests/card-store.js
node tests/food-card.js
node tests/food-recipe.js
node tests/cooking-club.js
node tests/cover-card.js
node tests/safe-areas.js
node tests/jenna-sheinelle.js
node tests/franchises.js
node tests/card-quote-cb.js
node tests/card-discussion-cb.js
node tests/landing.js
node tests/split-image.js
node tests/help.js
```

Each script prints a `PASS` or `FAIL` line per check, ends with
`all checks passed` or `FAILURES: n`, and exits non-zero when anything failed,
so `node tests/x.js && node tests/y.js` does the obvious thing.

`BASE` overrides the URL if the server is somewhere else:

```sh
BASE=http://localhost:9000 node tests/card-delete.js
```

## What is here

- **`card-invariants.js`** — the things that must not move: the default
  card's canvas pixels and its exported bytes, the workspace fitting on
  screen at desktop sizes, and the columns stacking below 1040px.
- **`card-delete.js`** — deleting a card from the rail: confirmation,
  undo, renumbering, which card is selected afterwards, and the floor of one
  card.
- **`card-temp.js`** — provisional cards: the workspace opening on one,
  styles swapping it rather than adding, the plus and each kind of first edit
  committing it, committed cards surviving the exploring, and delete and undo
  behaving with a preview on screen.
- **`card-text.js`** — the Text card: the reference's composition, the two
  layouts, bold and italic (including that the italic is a drawn face rather
  than a slant), paragraphs through the card document, the fitting rule and
  its warning, the toolbar it gets, and three styles in one carousel.
- **`food-card.js`** — the Cooking Club headline card, read off the rendered
  canvas: the corner's diagonal is a straight 45° flush to both edges and the
  lockup clears all three sides evenly, every line's box is the measured line
  plus the same padding with the same height and gap, the boxes follow left,
  centre and right, the five stars are identical and evenly pitched with full,
  half and empty each painting the right colours, the count and the rating
  hide, no arrow is laid out any more, one line to four keep the pitch, copy
  too long stops at the floor and warns, nothing crosses the corner, the photo
  reaches all four edges, and the exported JPG is the preview at 4:4:4. It
  asserts the default card's canvas hash, `3944407463`. Two deliberate design
  changes have moved that number and each was re-recorded with the change:
  `3020349958` while the corner was top-right, `3769329051` once it moved to
  the top-left, and this one once the swipe arrow was removed — which is the
  only one of the three that moved the composition rather than just repainting
  it. And it
  covers the photograph's rotation: the controls sitting in the image panel,
  a quarter turn leaving the boxes, the rating and the corner's own
  pixel count untouched, no angle leaving a corner of the canvas empty even
  with the pan dragged past the edge, zoom still biting on top of a turn, the
  rotation surviving a round trip through the workspace, Reset putting it
  upright without altering the upload, and the export carrying it.
- **`food-recipe.js`** — the Cooking Club Recipe card: the mockup's
  composition read off the canvas, every description starting at one x with
  wrapped lines following it, bold quantities proven by the ink of the same
  glyph set both ways, the two forms of fraction (a standalone one whose
  first numeral inks the same height as a whole number's on the same
  baseline, and the superscript inside a mixed number, smaller and clear of
  the baseline), the rules
  between sections and never after the last, the controls the template now
  owns being absent, the rise-then-shrink fitting in single pixels and its
  return to the standard size, the overflow continuing onto a new card, two
  columns balanced by height with a clear gutter, and the export matching
  the preview. Then the TITLE, in the brief's own four cases — short, long,
  two lines, three lines — each measured off the canvas for a right edge
  that never passes the margin, a left edge that never precedes it, not a
  word dropped, and a size that stays above the section headings; with the
  order of the fitting proved both ways round (thirteen long rows step the
  rows and leave the title at 90; eighteen make the title itself step, down
  its ladder and no further). And REORDERING: a grip on every row and every
  heading with no up/down buttons left, a drag lifting the row and showing
  one insertion rule, an ingredient dropped above, below and in the middle,
  a drag past its section's end staying inside it, a whole section moving
  with its heading and rows intact, the keyboard moving the same item and
  keeping the focus, nothing left behind afterwards, and the new order in
  the card, the model and a save-and-reopen.
- **`cover-card.js`** — the Cover: the grid measured off the rendered
  canvas rather than off the layout (three columns of 360, three rows of
  460, 30px gutters and margins, the headline tile spanning exactly two
  columns), the lockup at the size the other cards draw it, seven
  photographs filling their tiles at any orientation and edited
  independently, an empty tile and a cleared one, balanced headline breaks,
  the 65px floor with whole lines dropped and counted, three lines fitting
  outright now that no arrow sits under them, dates of three lengths staying
  inside the tile, nothing in the
  stack overlapping, a file dropped on a slot and on the card reaching the
  tile under the pointer and no other (with `tileAt()` checked at every
  tile's four corners), the slot preview showing the pixels its tile shows,
  the hover wash appearing and clearing, and the export at 1200x1500
  matching the preview.
- **`food-typeset.js`** — the headline card's editorial line breaking: a
  stranded last word and a sliver last line each rewrapped at the same line
  count, size and copy, four good rags left byte-identical beside them, no
  word marooned mid-block, Enter moving a word to the next line and the pass
  never moving it back, the space absorbed and restored, alignment held on
  both settings measured off the canvas, the caret landing either side of a
  break, the break surviving a round trip through the carousel and reaching
  the exported JPG, and Enter refusing to make an empty line.
- **`card-image.js`** — the supporting image, under both of its models.
  *Floating*: the three aspects held exactly through a cycle of shape changes
  and the area kept across them, a drag into the type reported blocked and
  pushed to the nearest legal spot, a drag past every edge still inside the
  margins, the image moved both above and below centred copy, a click
  selecting it and a click away finishing, four corner handles that resize
  without distorting, Shift-panning the photo without moving the frame,
  `elementFromPoint` over the frame landing on its own node (so it can never
  be stuck behind the type), the lockup never covered, and — the fault this
  was written for — no type ink inside the frame at any of eighteen
  combinations of placement, shape and headline length, with a frame the
  moved type still clears left exactly where it was put.
  *In the copy, on a Text card*: three paragraphs offering four boundaries in
  order, the picture taking every one it is dropped on with the copy dividing
  around it (ink on both sides between two paragraphs, none above it above
  the body, none below it below the last), a `caretRangeFromPoint` hit on the
  first character under the band landing within one character of itself, the
  crop and zoom and shape surviving a move, the body stepping down to keep a
  picture and never below its floor, the brief's exact message when it will
  not fit, the copy intact and nothing on the lockup, and a refused move
  handing the picture back to the boundary it was on — the copy length where
  one boundary fits and another does not being *found* by stepping the frame
  rather than hard-coded. And the export matching the preview.
  *The control itself*: on each of the three styles the Image group is on
  screen with a non-zero box, and a photograph chosen through its own file
  input — not through the engine's setter, which is what every other check
  here uses — lands on the card and opens the shape and zoom controls.
  *The two modes*: the Adjust control turns the second one on and the frame
  says so, a drag then moves the photograph and leaves the frame where it
  is, and with it off the same drag moves the frame and leaves the crop
  alone; the options show only while the picture is selected. *Two bands*: a
  photograph and a screenshot on one text card sit on their own boundaries in
  the copy's order, with the caret still on the glyphs below the first.
  *The anchor*: across three styles, two alignments and three shapes,
  centred type puts the frame's centre on the card's axis to the pixel and
  left-aligned type puts its left edge on the copy's own left edge (100,
  and the quote card's 80); the anchor survives a resize from all four
  corners; switching Align re-places the picture in the same render with
  its size, crop, zoom, shape and height untouched, and switching back puts
  it back. *The pair*: a bubble arriving leaves the picture on the card,
  the middle of the picture is not a legal bubble centre, and each dragged
  at the other stops clear of it. *The names*: the toolbar says
  "Background image" and "Inset image".
- **`card-social.js`** — the social comment, from the brief's own list: a
  short Instagram comment, a long Facebook one, a multi-paragraph X post and
  an unusual ratio all take the FILE's proportions rather than a preset, with
  the height derived from the width and a long comment really taking more of
  the card than a short one; all four corner markers of the screenshot are on
  the canvas, so nothing is cropped; Width sets the width and the ratio never
  moves, Reset restores it; the frame drags, stays inside the safe margins and
  never reaches the lockup; a photograph and a screenshot sit on one card with
  the same clearance between them as off the type; one taller than the card is
  capped by the card's height and held with a warning that names it; and the
  export keeps every edge of its text (156 of 156 measured) and matches the
  canvas to within two levels.
- **`card-list.js`** — the Text card's four list formats, against the
  supplied bullet reference: the marker column is that mock's own gutter
  with every disc inking at the same x and the copy indented by exactly it,
  a wrapped line starts under its item's first letter, and the caret still
  lands on the glyphs at all four styles once the measure has narrowed
  (hit-tested, worst offset one character). Then the editing: numbers run in
  order and renumber when an item is added, deleted or moved; Enter starts
  an item and Shift+Enter breaks the line inside one; Enter at an item's
  start cannot make an empty one; Alt+↑/↓ moves an item with the caret in
  it; a two-digit list widens the column rather than crowding the text.
  Checkboxes tick one at a time from their own hit targets, the tick is more
  ink on the canvas, the state is an attribute on the item and so survives a
  move, a change of format and a save. Switching format never touches the
  words; Plain text draws no marker and reserves no column; choosing a list
  puts the card on Left. And the card's existing limits, unchanged by any of
  it: the type steps down to 52 and no further, an edit past the floor is
  refused with the card unmoved, a card loaded with more than fits is
  clipped and says so with no marker beside a line it did not draw, and the
  marker in the export is the one on screen.
- **`card-wrapping.js`** — the rule that automatic wrapping is a RENDERING
  decision and never a content mutation, which a regression broke. Its
  central assertion is the invariant that would have caught that on day one:
  the same content and the same intentional breaks give the SAME lines,
  size and box however they were entered — typed character by character,
  typed word by word, pasted whole, loaded from a record, and saved and
  reopened in a new tab, with and without a manual break in the copy. Then
  the behaviour around it: Enter absorbing the space and Backspace putting
  it back over the writer's break but not over one the canvas chose (driven
  with real key presses, because a synthetic event carries no browser
  default and the check would pass by accident), editing either side of a
  break, copy added and deleted again returning the same layout, one line
  to four with a step spent only where it earns itself and never below 78,
  no last line carrying a single word, the arrow drawn inside the white box
  on every headline the card accepts and held rather than drawn outside on
  one past the ceiling, an edit past the floor refused with the card
  unmoved, the one-time correction of cards saved by the broken build (with
  the original kept and the marker that stops it running twice), the caret
  still on the glyphs across a manual break, and the export agreeing with
  the preview.
- **`card-store.js`** — the series surviving the tab. A reload in the same
  browser context is exactly what closing and reopening a tab is, so that is
  how every check is driven. The claim being tested is not that something
  came back but that the SAME thing did: three cards, one carrying a real
  photograph, come back in order, on the card that was selected, with the
  canvas hashing identically and the EXPORT byte-identical — the one that
  would catch a lossy re-encode of the picture. Then the rules around it: the
  provisional card nobody worked on is not saved, a deleted card stays
  deleted, Delete all asks before it clears and Cancel and Escape both take
  the question back, a cleared series does not come back, and the Builder's
  drawer is not Cooking Club's. Last, with `indexedDB` taken away before any
  of the page's scripts run, the workspace still opens, still edits and still
  commits — it simply does not remember.
- **`card-meme.js`** — the Meme card, read off the CANVAS wherever it can
  be. Each of the six arrangements is given a photograph of its own colour
  per panel and the panels are found by sampling: every panel's four corners
  carry its own picture and the seams at x=600 and y=750 are real edges.
  Then the strips against the reference: the centre caption's two lines at a
  pitch of 65 with boxes taller than the pitch (so they overlap into one
  white mass), the block centred on the card, each line in its own fitted
  strip rather than one box across the panel, and the padding equal to
  0.22em of the line's own ADVANCE. A panel caption sits 20px above its
  panel's bottom edge, at 45px, on all three panels. The lockup moves
  top-left when a caption is under it and stays bottom-centre when nothing
  is, nothing can override that, and the corner it moves to is checked too:
  the template's caption at Top clears the lockup there and a longer one
  does not, which warns. Then the behaviour,
  driven with a real pointer: clicking a caption on the card puts the caret
  in it, editing one caption leaves the others alone, a caption too long is
  refused whole with the card unchanged, dragging a photograph hard against
  every edge at zoom 2 leaves its neighbours untouched while its own panel
  stays filled, Top / Centre / Bottom is the whole of where a caption can go
  and dragging its strip moves nothing because there is no handle to grab,
  the two caption treatments switch each other off and keep their words,
  the yellow box is the published card's yellow,
  reordering carries a panel's photograph and its caption together, and
  4 → 1 → 4 brings the fourth panel's work back. Then the editing surface
  itself, which is where this card went wrong first: the pointer over a
  caption's words finds the EDITABLE and not an overlay rect, the cursor is
  `text`, the caret is the charcoal the caption is drawn in rather than the
  card's white, and a double-click picks a word. A synthetic file `dragover`
  is `defaultPrevented` over a meme panel, over a caption AND over a
  headline card's inset frame — the overlay used to swallow it, nothing
  called `preventDefault()`, and the browser navigated the page to the
  image. And the photograph drag: released inside its own panel it is the
  crop and moves nothing; carried into another panel both panels say so and
  the pan freezes; dragging back takes it off again; letting go trades the
  two panels over, caption and all. Finally the round trip is
  pixel-identical, the export is the card on screen, the toolbar shows the
  Meme panel's five groups and none of the controls a meme card has no use
  for, and a photograph arrives through the real file input.
- **`cooking-club.js`** — the workspace: it opens on a provisional card and
  commits on the first edit as the Builder does, Headline and Recipe cards
  live in one project each keeping its own content, duplicate inserts an
  independent copy after its original, reorder moves a card with the
  selection following it, delete and undo behave, and — on the same shared
  component — the Carousel Builder's rail has neither new control.
- **`card-body.js`** — the Text card's body copy: the Enter key driven
  through the real keyboard (one press a soft break, two a paragraph, the key
  unable to make a blank line), a paste keeping its own breaks, and the hard
  floor — copy that would cross it refused whole, the card unchanged to the
  pixel, "Shorten text." shown and cleared by a deletion. Under all of it,
  the one contract: for one paragraph, several, a hard break, blank lines, multiple spaces,
  mixed emphasis, short copy, long copy and both alignments, the offset
  between the drawn baselines and the browser's own line boxes must be the
  SAME for every line. It also checks that a blank line costs one empty line,
  that clicking a glyph puts the caret on it, that typing does not move the
  copy above, and that no ink ever enters the lockup's protected zone — in
  the preview or in the exported file.
- **`card-emphasis.js`** — bold and italic across the styles: one pair of
  buttons on every toolbar, what each face is allowed to do and the refusal
  where it is not, the drawn ink growing when a line is bolded and the
  overlay box following it, the real italic face, emphasis kept per card
  through the rail and into the export, the placeholder on a block that now
  holds markup, and a card with no emphasis handing the canvas no flags.
- **`safe-areas.js`** — where a platform cuts a card, and the corner placed
  against it. The arithmetic first, because it is the part that can be
  proved: the profile grid keeping the full height and 1125 of the width,
  and both branches of the crop — a square card losing its sides in the same
  3:4 grid, a 9:16 card losing its top and bottom. Then the fault it was
  built for, measured on the canvas rather than described: the Cooking Club
  lockup's ink wholly inside the crop line, at the same clearance off it as
  off the top, at its own 180px size, in a 390px corner — with the corner's
  own expression re-evaluated at the pre-fix inset to show it returns the
  corner it replaced, so the rule is the same one. Finally, that the
  placement panel removed by request has not come back: no control and no
  guide layer on either workspace, and the Carousel Builder not loading the
  table at all, having no use for it.
- The redesign's own checks live in the suites they belong to rather than in
  a suite of their own: `card-invariants.js` carries the filmstrip above the
  fold, the Export dialog opening and closing, and the gradient's single
  colour (a photograph uploaded through the card's real file input no longer
  moves the scrim); `cooking-club.js` checks the shared shell reached BOTH
  workspaces; `landing.js` checks the Artkit header on each.
- **`landing.js`** also carries THE SHELL, since the bar reached every page:
  one `.app-header-inner` per page at the same 58px with the lockup at 26,
  the way home everywhere but the home page itself, and the centre holding
  the template's name at weight 900/26px on a tool page and `&lsaquo; back`
  on a category page — with no `.brand-band`, `.home-link` or
  `.export-panel` left on a tool page. Then each of the five editorial tools
  is exported THROUGH the bar: click Export, check the date is prefilled with
  the caret in front of it, type a name, click Download and assert the file
  that arrives. That last one is what says the swap worked — the dialog's
  field and button kept the ids the old panel's had, so every engine's own
  handler carried on untouched. The calendar's three remaining tabs are
  switched too, its fourth having gone with the panel inside it.
- **`split-image.js`** — the Split Image tool's layouts, read off the CANVAS
  rather than off the layout object: the hero split dividing at 1440 of 2400
  and 1152 of 1920, the divider still the same 12px every other layout draws,
  and the four even layouts unmoved at their own midpoints and thirds and
  quarters. Then the rules around it: the hero button disabled on the square
  output with the selection falling back to 2-Split, the square still offering
  exactly one layout, the five-button row fitting its panel with nothing
  clipped, and a file dropped on each slot filling the panel it belongs to —
  checked by colour, so which panel took which file is read from the pixels
  rather than inferred from the control.
- **`help.js`** — the Help page. Most of it is the STRUCTURE the copy sits
  in rather than the copy itself: the shell's header, sidebar, breadcrumb and
  search still there, the shell's own `Help` heading kept in the document and
  hidden only visually, the brief's five FAQ categories carrying its
  twenty-six questions in its own order, and the accordion proved to be a
  native `<details>` that opens on a click AND on Enter with the shell's one
  focus ring on it. Then the things a later change could silently falsify:
  the contact button's `mailto:` address and subject, its label measured
  against its own fill (it shipped for one build as ink on ink — a black pill
  with invisible type — because `.help a` outranked a bare `.help-btn`), the
  ink on all three tints against 4.5:1, the bands filling the content column
  while no paragraph is stretched across it, and no sideways scroll at six
  widths. The last two checks read the SOURCE rather than the sentence: the
  page says duplicate and reorder are TODAY Food only and that the other five
  tools do not save, so the suite asserts `assets/carousel.js` still defaults
  both to false and that exactly four pages load `assets/store.js` — the copy
  needs rewriting when the application moves, not before.
- **`card-quote.js`** — the Quote card: the reference composition read off the
  rendered canvas, the automatic sizing from a short quote to one too long for
  the card, a long source, no caption, the quotation marks added on commit,
  the toolbar it gets and the one it does not, and four cards of two styles in
  one carousel each keeping its own work.

The hashes these assert, and the reasoning behind them, are recorded in
`CLAUDE.md` under Repository conventions. A test that disagrees with that file
is a bug in one of the two — work out which before changing either.

## Writing another one

Drive the page through `window.__card` (the card engine) and
`window.__carousel` (the workspace), and check what was **rendered** rather
than what was set: read pixels off the canvas, hash them, measure geometry
from `getBoundingClientRect`. A test that only reads back the variable it
just wrote proves nothing.
