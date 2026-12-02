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
node tests/card-invariants.js
node tests/card-delete.js
node tests/card-quote.js
node tests/card-temp.js
node tests/card-text.js
node tests/food-card.js
node tests/food-recipe.js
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
  hide, the arrow sits below or beside, one line to four keep the pitch, copy
  too long stops at the floor and warns, nothing crosses the corner, the photo
  reaches all four edges, and the exported JPG is the preview at 4:4:4.
- **`food-recipe.js`** — the Cooking Club Recipe card: the mockup's
  composition read off the canvas, every description in every section
  starting at one x with wrapped lines following it, bold quantities proven
  by the ink of the same glyph set both ways, fractions built from the face
  rather than asked of it (½, ⅔ and ⅜ sharing one ink band), the rules
  between sections and never after the last, the brief's recipes from five
  ingredients to one that will not fit, the warning and the continuation
  card, two balanced columns, the paste parser on TODAY.com's own list, and
  the exported JPG matching the preview.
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
