# TODAY Toolbox — working rules

## Typography and punctuation: a mandatory standard

Every graphic this repository produces, and every piece of copy written for
one, uses real typographic punctuation. This is a quality-control standard,
not a design preference. It is applied automatically, every time, without
being asked.

### 1. Curly quotation marks and apostrophes — always

- Double quotes: `“ ”` — never `"`
- Single quotes and apostrophes: `‘ ’` — never `'`

Correct: `The chef said, “It’s the best dish we’ve made.”`
Incorrect: `The chef said, "It's the best dish we've made."`

### 2. Em dash `—`

For a break in thought, an abrupt shift, or an emphatic aside. Set it
closed up, with no spaces either side, per standard American editorial
style.

Correct: `This dish—rich, smoky, unforgettable—defines the menu.`
Incorrect: `This dish - rich, smoky, unforgettable - defines the menu.`
Incorrect: `This dish -- rich, smoky, unforgettable -- defines the menu.`

### 3. En dash `–`

For ranges and spans only.

Correct: `2025–2026`, `Monday–Friday`, `9 a.m.–5 p.m.`
Incorrect: `2025-2026`, `Monday-Friday`

### 4. Ellipsis `…`

One character, never three periods.

Correct: `And then…everything changed.`
Incorrect: `And then...everything changed.`

### 5. Hyphens `-`

Only where grammar calls for one: compound modifiers and hyphenated words.
Never as a substitute for an em dash or an en dash.

Correct: `award-winning`, `behind-the-scenes`, `first-ever`

### 6. Copied and pasted text is never trusted

Text pasted from anywhere — a CMS, a doc, an email, a message — is assumed
to carry straight quotes, double hyphens and three-period ellipses. It is
converted on arrival. Wording, spelling, meaning and intended punctuation
are preserved exactly; only punctuation *characters* change. Approved copy
is never rewritten to suit these rules.

### 7. Final proofread before anything is presented or exported

Before a graphic is shown, described or exported, its text is checked for
straight quotes, straight apostrophes, three-period ellipses, double
hyphens and spaced hyphens. The same check applies to copy written in
conversation.

### 8. Non-negotiable

Apply automatically. Do not wait to be asked, and do not treat a violation
as a stylistic choice.

## The mechanism

`assets/smart-punctuation.js` is the single shared implementation. It
exposes `window.smartPunctuation(text)` and
`smartPunctuation.findStraight(text)` (the proofreading scan). Every tool
that puts free text on a graphic loads it and converts on paste and on
blur, before rendering.

Rule order inside the converter is load-bearing: ellipsis, then en dash
(ranges), then em dash, then quotes. The en dash must run first, or
`9 a.m. - 5 p.m.` becomes an em dash before the range rule can see it.

Any new tool that accepts free text loads the same file and wires the same
two events. Do not reimplement the rules locally — three copies would
drift.

### Known limits

- `5'10"` becomes `5’10”`, not the primes `5′10″`. Primes are outside the
  stated standard and are not invented here.
- Quote direction is contextual, not parsed. The elision list (`’n`,
  `’tis`, `’em`, `’cause`, `’round`, `’til`, …) covers the common cases;
  something unusual may still need a manual fix.
- A hyphen used as a deliberate separator between words becomes an em dash,
  because a spaced hyphen between words is exactly the incorrect form the
  standard names.

## Proofreading

`assets/proofreader.js` checks spelling, grammar and punctuation;
`assets/proofread-ui.js` draws the marks and the popup. Every tool that takes
copy loads both, and the dictionary under `assets/dictionary/` is fetched on
the first focus of a text field, never at page load.

The engine is **cautious on purpose**. These are display graphics: headlines
are fragments by design, eyebrows are shouted in caps and the copy is
conversational, so a checker that nags at correct editorial writing is worse
than none. Each field declares a register — `display` or `prose` — and the
sentence-level rules run only on prose.

Three standing rules for anyone extending it:

- **Never flag what another part of the toolbox fixes by itself.** Straight
  quotes, `...` and `--` are converted automatically on paste and on blur, so
  the proofreader leaves them alone.
- **Never widen a rule that cannot be made precise.** Sentence fragments,
  general run-on and missing-comma detection and "awkward phrasing" are left
  out rather than faked — none can be done without a parser, and a regex
  imitation flags good copy. A new rule ships with a true positive *and* a
  near-miss it must not flag, both in the test corpus.
- **Never rewrite the writer's words without a click.** The engine only ever
  returns issues; the only code that writes to a field is the Accept button.

Known decisions, so they are not mistaken for bugs: British spellings are
flagged with the US form first, because this is a US newsroom; the dictionary
is SCOWL's, whose licence is committed beside it and requires attribution; and
names the general dictionary lacks belong in `assets/dictionary/today-terms.txt`
so the whole team gets them, rather than in one person's browser.

## Three rules that govern every template

These three sit above the per-template notes because they govern all of them,
and each was written after a regression that the rule would have prevented.
Anything below this section is a consequence of these; where a per-template
note and one of these disagree, these win.

### 1. Automatic wrapping is a RENDERING decision, never a content mutation

A line break the ENGINE chose belongs to the layout and nowhere else. It is
drawn, it is mirrored into the overlay so the caret lands on the glyphs, and
it is discarded on the next render. It is NEVER written back into the card's
content, never stored by `getState()`, and never read back as if the writer
had typed it.

A line break the WRITER typed is content. It is stored, it survives a
reload, it is never moved by the balancer, and it is never removed to make
copy fit.

The two are the same character on screen, which is exactly why they cannot
be told apart by looking at the block. Any block whose overlay holds real
newlines therefore needs a MODEL that keeps them apart: `clean` (the
writer's characters) beside `display` (the overlay's text, the same length),
with the engine laid out from `clean` and the caret mapped through
`display`. The Food engine has had one since its hard breaks shipped; the
Commercial Break card now does too.

THE WORKED EXAMPLE, because it is the whole reason this is written down. The
commercial blocks were given `data-breaks` and `inlineParas()` was taught to
keep the newline -- one line, no model. `syncEditableBreaks()` writes the
canvas's soft breaks into the overlay as real newlines, so the next read
handed the engine its own breaks as the writer's. They froze; each new word
could only extend the last frozen piece, and the ladder then spent all ten
of its points evening out a rag it had created. Typed word by word the
headline came out in four lines at 78px; the same copy loaded set in three
at 82.

So the invariant is testable, and `tests/card-wrapping.js` is where it is
tested: THE SAME CONTENT AND THE SAME INTENTIONAL BREAKS MUST PRODUCE THE
SAME LINES HOWEVER THEY WERE ENTERED -- typed character by character, typed
word by word, pasted whole, loaded from a record, and saved and reopened.
Any divergence between those five is this fault, whatever else it looks
like.

A card SAVED by a build that broke this rule is corrected ONCE, on restore,
with the original kept as a recovery copy and a marker written so the
correction cannot run again. `cbFixLegacyBreaks()` is the pattern.

### 2. Readability, balance and hierarchy over size and line count

Type size is not a goal and neither is filling a box. A layout is chosen for
how it READS, and the order is: readability first, then visual balance, then
the hierarchy between blocks, and only then the largest size that satisfies
those.

What follows from that, and is implemented rather than aspirational:

- A size LADDER is bounded and short. The Commercial Break headline is
  88-78, ten points, and 78 is a hard floor; the Text card is 65-52 for the
  body and then 100-85 for the headline. Past the floor the card WARNS or
  REFUSES the edit. It never keeps shrinking.
- A STEP MUST EARN ITSELF. A smaller size is spent only on a measurable
  improvement -- a line the card cannot show, or a rag a smaller size
  measurably evens out (`cbEven()` ≥ 0.90 to stop looking,
  `CB_HEAD_EVEN_GAIN` 0.08 before a step is taken). Never on a rounding
  difference, never to fill a line, and never on line count alone.
- A LINE COUNT IS A MAXIMUM, NOT A TARGET. Four lines is the Commercial
  Break's ceiling, not the shape to aim at; a one-line headline is a correct
  result.
- THE ANSWER TO A SHORT LINE IS A NARROWER BOX, not bigger type. Both
  Commercial Break boxes fit their own longest line.
- WIDOWS AND AWKWARD BREAKS ARE A COST IN THE CHOICE, not a pass afterwards:
  a function-word ending is charged inside the balancer's own cost
  (`CB_PHRASE_FRAC`), and where geometry disagrees, geometry wins.
- HIERARCHY IS NEVER WHAT GIVES. The Recipe card's title and headings do not
  move while the ingredients step down; the Commercial Break name can never
  be set below the headline's floor; the Text card's body gives way before
  its headline does.
- SPACING IS NOT COMPRESSED TO BUY ROOM. Leading, padding and the gaps
  between blocks are the design's; where room is needed it comes from the
  ladder, from a narrower box, or from a warning -- in that order.
- A VISUAL REGRESSION BASELINE IS NOT UPDATED TO MAKE A TEST PASS. A moved
  hash is investigated and explained in the commit that moves it, or the
  change is wrong. Every re-recorded hash in this file names the deliberate
  change that moved it.

### 3. Hanging punctuation is CONDITIONAL, and never costs a box its padding

Optical alignment earns its place only while comfortable negative space
survives around every visible letterform and mark. So a hang belongs outside
the TEXT COLUMN and never outside the container's own internal padding: a
quotation mark pressed on the edge of a white box is not optical alignment, it
is a box with no padding on one side.

And the room a hang needs is CONDITIONAL ON THE PUNCTUATION ACTUALLY BEING
THERE in the writer's text. Space is never reserved for a character that does
not exist, and it is never bought by inserting punctuation the writer did not
type -- that changes editorial intent, which is not the engine's to change.
Copy that opens on a mark gets the wider column; the same copy without one
gets the plain symmetric box and the measure back, recalculated as the writer
adds or removes the mark.

THE WORKED EXAMPLE is the Commercial Break Quote card, where both halves were
got wrong in turn. The hang was first paid for with a FIXED pad of 45px, which
put the first letter's ink on x 127 and the mark's own ink on **x 89 against a
box edge of 82** -- seven pixels, where the right pad is 31. The mark was
inside the box and still pressed on it, and the fault passed a test that only
asked whether the mark was inside. A gap is therefore MEASURED, never bounded.

The pad is derived rather than written down: `CBQ_PAD_X` plus the mark's own
reach from `cbqLeadReach()`, which is `leadHang()` of the block's first two
characters less the mark's left bearing plus the following letter's. It probes
TWO CHARACTERS and never the wrapped first line, because the measure decides
the wrap and the wrap must not be allowed to decide the measure. It is
recomputed per candidate SIZE, so the gap holds at the floor as well as at the
top of a ladder.

A COLUMN THAT MOVES WHEN THE WRITER CHANGES THE MARK IS NOT THE COLUMN THAT
MOVES UNDER THEM. This file's own earlier note argued for one constant pad on
the grounds that a moving column re-breaks copy "for no reason the writer can
see" -- and that reasoning still holds for a column that moves with a SIZE
STEP. Adding or deleting a quotation mark is a change the writer is making,
watching, and can undo. The two cases are not the same and must not be
collapsed.

THE ONE EXCEPTION IS NAMED HERE so that it is not later "fixed": the TODAY
Quote card's `commitQuoteMarks()` DOES enclose a committed quote in marks on
blur and before export. That was asked for on that card and is recorded under
it; the Commercial Break Quote card was asked for the opposite, and gets it.
The rule governs what an ENGINE may do on its own initiative to make a
composition work, not a documented editorial convention a template was given
deliberately.

## Repository conventions

- Plain static HTML, CSS and JS. No build step, no bundler, no framework.
- One folder per tool; GitHub Pages serves `main` directly.
- Local assets carry a `?v=N` cache-busting query. Bump the version on a
  page when its own scripts or styles change.
- `editorial-templates/calendar/calendar.css` is not edited.
- The Social Card's black lockup `assets/logo-black.png` is pre-sized from the
  official artwork by `assets/logo-black.build.py`, and must stay that way.
  The supplied original is 11723x1671: drawing it at the card's 247x34 costs
  136ms a render against a ~37ms keystroke budget, and its transparent
  padding would shift the mark. Both lockups are 720x98 so `logoRect()` is
  identical for either — the dek gap and the bubble guard both read that
  rect, so a file of another size would move the composition.
- The Social Card's type colour is one assignment in `drawLines()`, which is
  the only place card type is coloured — add no second one; the colour
  arrives as an argument. The body (headline and dek) is White or Charcoal;
  the eyebrow follows it unless overridden to Blue or Red. Automatic is
  `null`, never a copy of the body colour, and the drawn colour is resolved
  as `eyebrowInk || ink` at paint time — copying it instead would let an
  automatic eyebrow fall out of step or an override be overwritten. The
  overlay's caret and placeholder read `--card-ink` / `--card-ink-dim`, set
  on the stage for the body and on the eyebrow element for itself.
- THE LOCKUP PICKS ITS OWN COLOUR OVER A PHOTOGRAPH, and the GATE is the
  photograph rather than a threshold. `logoKey` is `null` for automatic --
  the eyebrow colour's own recorded pattern, and for its reason: the mark is
  RESOLVED at paint time by `logoResolved()` and never copied into state, so
  an automatic lockup cannot fall out of step with the picture under it and a
  writer's pick cannot be quietly overwritten. `'white'` / `'black'` mean
  PINNED, and automatic never overrides one.
  WHY A THRESHOLD WOULD NOT DO, measured on the cards as they ship, in the
  band above the mark so the mark is not in its own backdrop: white sits at
  **3.95:1** on a default headline or quote card against black's 4.13, and at
  **1.24:1** on a default meme card whose white mark is the approved
  reference. So "whichever reads better" flips the headline default by a
  margin of 0.18 and a 3:1 bar flips the meme card -- either moves
  `a14fcf56d18e9ea3`, `dadee5dc637029f2` and the six default exports.
  `photoBehindLogo(l)` is the answer: with no picture there the card is on
  its own approved flat ground and NOTHING is judged, so every default card
  is untouched BY CONSTRUCTION rather than by a number that happens to clear
  it -- the same shape as `emFlags()` returning null. Removing the gate was
  tried: all three default cards flip to black, which `tests/card-logo.js`
  is what caught.
  THE MARK FLIPS WHEN WHITE CANNOT BE READ, not merely when black would read
  BETTER, and that is the half that was got wrong first. The rule shipped as
  "whichever reads better" and a screenshot showed why it is wrong. Measured
  across flat photographs from black to white, on a bottom-placed card:
  WITH THE SCRIM ON the backdrop under the mark is the SCRIM rather than the
  picture -- it moves only from rgb(83,95,104) to rgb(121,133,142) -- and
  white never falls below **3.76:1** even over a PURE WHITE photograph. Yet
  "whichever reads better" still flipped from photo 190 up, swapping the mark
  on a card whose type above it is all white and reads perfectly.
  WITH THE SCRIM OFF white is **1.00:1** over white, 1.67 at 200 and 2.32 at
  170, crossing the bar at about 150 -- which is the case the feature exists
  for and the case the brief described, "too bright or white and there's no
  contrast".
  So the test is white's OWN ratio against `INK_MIN_CONTRAST`, the 3:1 this
  card already judges its type by (WCAG's bar for large text, which this mark
  is) rather than a number invented here, AND black must beat white, or a mid
  grey where neither reads would flip for nothing. Both halves are pinned in
  `tests/card-logo.js`: the flip, and the scrimmed card that must NOT flip.
  THE DECISION IS TAKEN WHERE THE CONTRAST NOTE'S IS, beside `syncInkNote(l)`
  -- the photograph, the gradient and any plate are on the canvas and the type
  is not -- and the mark is painted ~40 lines further down the SAME render, so
  one pass decides and draws. There is no feedback loop to settle, because
  nothing behind the mark depends on the mark. My own first probe read the
  headline card at 1.82:1 by sampling AFTER the mark was drawn, which is the
  white artwork measured against itself: the fault this file already records
  for the note, walked into again.
  `logoMarkRect(l)` IS THE ONE PLACE THE DRAWN BOX IS COMPUTED, read by the
  draw and by the check, because they are not `logoRect()`: that is what the
  TYPE is composed against, while `logoDrawTop()` moves the artwork for a
  brand that puts it at the opposite end and a meme card hands the layout its
  own `logoX` / `logoTop`.
  EACH LOCKUP'S INK IS MEASURED off its own artwork rather than written down,
  memoised per key and weighted by alpha, so a resupplied file is answered
  instead of a stale constant -- the reason `build-logos.py` prints the Food
  marks' inks. Both committed files are flat: white is 255,255,255 over all
  37,659 of its inked pixels and black 0,0,0 over 37,296.
  THERE IS NO THIRD CHIP, by request. The two show whichever colour is
  RESOLVED and clicking one pins it, so the row always says what is drawn and
  pinning is ONE-WAY on a card; a new card starts automatic again. That is
  also why `blankDoc()` no longer writes `logoKey` for the Text and Meme
  cards -- left there, every new card would be born pinned and the check
  could never fire. Those two facts are `logoFallback()` now, which is what
  automatic resolves to with no photograph.
  IT SAYS NOTHING, by request: the lockup is branding rather than copy, so
  there is nothing for a writer to fix and a note would only nag.
  A RECORD SAVED BEFORE THIS carries an explicit colour and comes back
  PINNED. That is the stated limit rather than a fault -- nothing a writer
  already approved is changed under them -- and it is why no migration like
  `fixLegacyHeadBreaks()` was written: there is no way to tell a colour
  somebody chose from one the template wrote.
  A BRAND WITH ONE LOCKUP is never judged (`LOGOS.length < 2`), the same "a
  control with one answer" rule Align follows on the meme card; the
  Commercial Break cards draw `cbLogoImgs` per preset and never touch this.
  THREE SUITES READ THE STORED KEY WHERE THEY MEANT THE DRAWN MARK and were
  corrected rather than worked around -- `card-delete.js`, `card-quote.js`
  and `card-text.js` each asserted `logo() === 'white'` or `'black'` on a
  card nobody had pinned, which is null now. They read `logoResolved()`, and
  `card-delete.js` asserts BOTH: white drawn, null stored. A test that
  asserts a card's state where it means its pixels is the fault this records.
- The Social Card's contrast note is advisory and must stay that way: colour,
  gradient and placement never adjust each other. It samples the backdrop
  BEFORE the type is drawn — measured afterwards the type is part of its own
  backdrop, reading high for dark ink and low for light ink — and each colour
  is judged against the blocks it actually paints.
  White is exempt while the gradient is behind it, and that is measured, not
  lenience: the scrim exists for white, and the reference design puts white
  over its thin upper part at 1.6–1.8:1, so judging white there would open
  the tool with a warning about the design itself. With no scrim (Centre
  placement, or the gradient off) white is judged like any other colour.
  Do not "fix" the exemption without re-measuring the default card.
- The Social Card's gradient has no position control and must not be given
  one: it is derived from Place. Bottom keeps the reference's bottom-up ramp,
  Top mirrors it, Centre draws none. `gradSide()` is the single source of that
  truth and `gradientOn()` combines it with the user's checkbox; the colour
  sampling band follows the same rule. The bottom case's arithmetic
  (`gradStart() * H`, `H - startY`) is left exactly as written — the
  algebraically identical `height * H` differs by an ulp and moves the
  default card's pixels.
- The gradient's Strength has a deep end, and the PIVOT is the whole shape of
  it. The scrim used to stop at `--gray-600` whatever the slider said: white
  over the type measured 1.63:1 at the design's 0.70 and only 1.84:1 at 1.00,
  and the card's foot went no darker than rgb(54,59,67). Past 0.70 TWO things
  now travel, and both are needed: `gradNeutral()` takes the colour to
  `NEUTRAL_DEEP` — near-black, rgb(11,13,16) at full strength — and
  `gradSoftness()` eases the exponent from the reference's 1.15 toward 0.9.
  The colour alone is not enough, and that is measured: it is the foot of the
  card that has all the density, so near-black there moves the headline's own
  first line only from 2.4:1 to 2.6:1. Easing the ramp brings the density up
  the band, and the same line reads 3.26:1 with the note's reading over the
  whole of the type at 2.55.
  At and BELOW 0.70 `gradNeutral()` returns `--gray-600` and `gradSoftness()`
  returns `SOFTNESS` itself, so the expressions evaluated are the identical
  ones and the reference card, every look already made and the recorded hashes
  are untouched — the range was added where there was none, not spread over
  the existing one. Do not "simplify" either into a single ramp from 0: that
  moves the default card's pixels. `gradOpacity()` is NOT part of this and
  must not be: it already reaches 1 at about 0.69, which is exactly why the
  shape of the ramp, not the opacity, is what was left to give.
- The Social Card's bubble edge inset is 60px, and that number is load-bearing
  rather than cosmetic: it is the largest inset at which a 433px bubble can be
  placed both above and below centred text. At 75 or 100 there is nowhere legal
  to put one and the bubble appears frozen. Do not raise it without re-running
  the free-space count.
- THE NAMES ON THE LANDING PAGES are the team's. They lived in the TILES for
  a while; they live in the TEMPLATE REGISTRY now (see THE ARTKIT TEMPLATE
  LIBRARY below), which is the one place a template's name, section,
  destination and keywords are written down.
  The rule those names follow is unchanged -- the TODAY lockup plus the word
  that FOLLOWS "TODAY", so the Food workspace is TODAY Food and the Carousel
  Builder is called simply TODAY, with no word left after the mark.
  Internal identifiers, folder names (`social-card/`, `food/`), the export
  filename prefix `cooking-club` and every comment still say the old names on
  purpose: a mechanical rename would change the file every export is called
  and bury the change that mattered.
- A template that is ANNOUNCED BUT NOT BUILT is a `<span class="template-tile
  is-soon">`, never an `<a>`, and that is the mechanism rather than the
  styling: with no href there is nothing to click, nothing for Tab to reach,
  nothing to open in a new tab and nothing to drag to the address bar, with
  no JavaScript and no empty page invented to link to. It is the same rule
  the Builder's style bar follows for a style that has no layout -- a
  disabled button, not a link to nowhere. The tile is the pale `--tint` its
  own `fill-*` class already declares (the token the home page's cards use,
  so no new grey), the name in the body ink, `Coming soon` under it, and the
  hover and active lifts cancelled, because a tile that rises under the
  pointer is promising something it cannot do. `tests/landing.js` checks the
  mechanism, not the look.
- FINISHED WORK IS PUBLISHED WITHOUT BEING ASKED. `main` is the branch
  GitHub Pages serves, and the team sees nothing until a commit reaches it.
  So when work is committed on the working branch and the suite is green,
  fast-forward `main` to it, push, and say so — do not ask first. This was
  asked for after the same question had been answered the same way four
  times running.
  FINISHED MEANS TESTED: the whole of `tests/`, green, immediately before
  the push. A push to `main` is the one step in this repository that cannot
  be taken back quietly, so a red or skipped suite stops the publish and is
  reported instead of being pushed past.
  ONLY EVER A FAST-FORWARD. If `main` has moved and the push is no longer
  one, stop and say so rather than reconciling it: never force-push `main`,
  never rebase it, never rewrite anything on it.
  Nothing else changes. Work still lands on the working branch first and
  still raises no pull request unless one is asked for; this says when
  `main` catches up, not where the work is done. And still ask first for a
  change whose shape the user has not seen — anything they said they want
  to look at, or work deliberately left half-finished.
## The design inspector

- THE CARD PANEL IS **THREE TABS IN ONE COLUMN** on the three workspaces that
  run `social-card/app.js` -- TODAY, Jenna & Sheinelle and Franchises --
  headed **Customize** and holding **Background | Text | Elements**. It was
  ONE SURFACE laid out as a 24-column grid with every control a style owns on
  screen at once, and the column had stopped fitting them: measured, a
  headline card needed **667px of content against 638px of room** at 1440x900
  and scrolled at every common window size. It fits at every one now, on
  every style, on every page.
  TODAY FOOD KEEPS ITS OWN PANEL, by request, which is why the 24-column grid
  rules stay in `social-card/style.css` -- that page still reads them, and
  the comment recording why they are 24 columns stays true of the page it is
  about.
- **A TAB IS A CSS FILTER ON `data-tab`, NEVER THE `hidden` ATTRIBUTE**, and
  that one decision is the whole of why the blast radius was small.
  `syncStyleBar()` in `assets/carousel.js` writes `hidden` on every sync to
  say which groups belong to the selected card. A tab filter written the same
  way would be undone on the next sync -- the regression this file already
  records for `data-brand-off`. So `hidden` goes on meaning *"this group does
  not belong to this card"* and nothing else, every existing suite selector
  keeps its meaning AND ITS COUNTS (sixteen groups on a headline card, five
  on a Commercial Break quote card), and the two mechanisms cannot race.
  `tests/inspector.js` asserts both halves: that one tab's worth is DRAWN,
  and that all sixteen are still un-hidden.
- THE RULE FOR WHICH TAB A CONTROL GOES IN, so a new one places itself
  without a decision: **what it changes -- the ground BEHIND the type, the
  TYPE itself, or an object placed ON the card.** A headline card splits its
  sixteen as **5 / 7 / 4**, which is the supplied mockup's own three panels,
  control for control.
- **A TAB WITH NOTHING IN IT FOR THIS CARD IS NOT SHOWN**, and if the active
  one empties on a style change the first non-empty one takes over. A
  Commercial Break Discussion card shows Background and Text and NO Elements
  tab at all -- the "a control with no answers can only make the card wrong"
  rule the meme card's Align and the Franchise select already follow.
- `assets/inspector.css` AND `assets/inspector.js` ARE THE COMPONENT, the
  `search.css` / `help.css` precedent: a component of its own rather than a
  fork of the design system. The JS self-wires on `DOMContentLoaded` like
  `assets/export-ui.js` and `assets/artkit/back.js`, so **no engine was
  touched and no page needed an init call**, and it declares no colour --
  every value is an existing `--select`, `--border`, `--text-dim` or a
  measure derived from one.
  **`assets/toolbox.css` IS NOT EDITED**, by request, so the five editorial
  tools, Split Image and the Calendar keep their uppercase labels and native
  checkboxes. That is a promise about seven pages this suite does not open,
  so `tests/inspector.js` reads it OFF THE FILE -- the uppercase
  `.control-label` still there, and no `is-inspector` anywhere in it.
- **THE IDS DID NOT CHANGE**, which is the mechanism, the same one that let
  the export panels become a `<dialog>`. A TOGGLE SWITCH is the **same
  `<input type="checkbox">`** restyled with `appearance: none`, not a
  replacement widget, so `gradToggle.checked` and the other ten read and
  write the element they always did; the suite asserts the tag and the type
  rather than the look.
- IT OBSERVES `hidden` RATHER THAN THE RENDER HOOK, and that is worth knowing
  because the other way is an easy mistake to make twice:
  `window.__cardRendered` is a FUNCTION SLOT, not an event, and
  `social-card/carousel.js` already owns it for the thumbnails -- so
  `addEventListener('__cardRendered')` would never fire and ASSIGNING the
  slot would steal the thumbnail refresh. A `MutationObserver` on the
  `hidden` attribute is the signal actually depended on and cannot be
  clobbered.
- THE PANEL IS **310px**, down from 360, and NARROWING IT DOES NOT MAKE THE
  GRAPHIC BIGGER -- stated here because the brief's goal reads as though it
  would. `.canvas-col .card-stage` is
  `width: min(560px, 100%, calc((100vh - 270px) * 0.8))`, so at 1440x900 the
  card is HEIGHT-capped at 504 while the centre column already had about
  300px of width spare. The card is still **504x630**, by request, and Food's
  still 480x600. What the redesign buys is VERTICAL: the panel stops
  scrolling and the writer sees four to seven controls instead of sixteen.
  ROOM STILL COMES FROM THE LAYOUT AND NEVER FROM COMPRESSING WHAT IS IN IT,
  which is this repository's standing rule: segmented buttons are still 32px
  and the gradient sliders went from 132px to **221** in the single column --
  wider in a narrower panel, because they no longer share a row.
- FOUR CONDITIONAL ROWS, the brief's own list: the background image's zoom
  and the bubble's zoom are NOT BUILT until a picture is loaded (they were
  built disabled), the gradient's Strength and Height go with the scrim, and
  the eyebrow's colour goes with the eyebrow.
  `ctl-strength` AND `ctl-height` ARE THE TRAP, and they take the
  `data-brand-off` cure: they live in the shared panel with `data-styles`, so
  `syncStyleBar()` writes `hidden = false` over any hide the engine sets. A
  `data-off` attribute is ORed into that same computation, so ONE READER
  still decides. `ctl-eyebrow` is in the headline panel, which that loop does
  not touch, so it is set directly.
- THREE SPECIFICITY FAULTS AND ONE OVERFLOW, each found by measuring rather
  than by reading, and each the trap this file already records -- an author
  rule outranks the UA's `[hidden]`:
  the inspector's own `.control-group { display: flex }` (0,3,1) outranked
  `.card-tools .control-group[hidden]` (0,2,1), so **hidden Commercial Break
  groups drew on a TODAY headline card**; `.col-title` in `carousel.css` and
  `.upload-slot label` in `style.css` both set `text-transform: uppercase`,
  so "CUSTOMIZE" and "ADD BACKGROUND IMAGE" shouted; and `.bubble-zoom` sets
  its own `display`, so the bubble Zoom drew with no bubble.
  AND THE HIDDEN FILE INPUT WAS 2505px WIDE. `#file-0` carries BOTH
  `file-input` and `sr-field` -- it keeps the first because
  `tests/card-background.js` finds it by that class -- and
  `.card-tools .upload-group .file-input` sets `width: 100%`, which outranks
  `.sr-field`'s 1px. It gave the whole PAGE a horizontal scrollbar, which
  `tests/card-invariants.js` caught at three window sizes.
  THE GRID RULE ALSO HAD TO BE SCOPED. `.builder-grid:has(.card-tools.is-inspector)`
  is more specific than the `@media (max-width: 1040px)` rule that STACKS the
  three columns, so unqualified it won and the columns stayed side by side on
  a phone -- measured, the canvas came out **200px wide**. It sits inside
  `@media (min-width: 1041px)` now, because the stacking rule is what keeps a
  click on the card's corner from landing on a control.
- `is-last` IS MARKED FROM GEOMETRY, NOT FROM THE DOM. The last drawn row
  carries no bottom rule, and the groups still hold the old grid's `order:`
  properties, so the last group in the DOM is not the last one DRAWN:
  measured, the marker sat on `ctl-bubbles` while the divider showed under
  `ctl-social`. It sorts on `getBoundingClientRect().top` -- read what is
  drawn, which is this repository's standing rule.
- JENNA'S GRADIENT ROW CLIPPED BY 126px, on headline and quote at all three
  window sizes, because its `ctl-gradient` holds the switch AND a row of four
  brand swatches where TODAY's holds only the switch. The stacking is DERIVED
  FROM CONTENT rather than from a list of class names -- `:has(> .grad-swatches)`
  joined `.image-rows`, `.upload-slot`, `.logo-row`, `.bubble-row`, `.bg-row`,
  `.toggle-row` and the rest -- which is the mistake this repository has
  already made twice with hand-written lists.
- **WHAT THE SUITES HAD TO LEARN, and it is one idea: OFFERED IS NOT DRAWN.**
  Seven suites asked "does this card have this control" with
  `offsetParent !== null` or a rendered box, which now answers "is this the
  tab I am on". They read `closest('[hidden]')` instead -- `syncStyleBar()`'s
  own answer, which the tab filter deliberately never touches -- and the
  click sites open the owning tab first with `window.__inspector.reveal()`,
  which is a no-op on a page without the inspector so one line is right
  everywhere.
  AND FIVE `toolsTitle` ASSERTIONS READ A LABEL WHERE THEY MEANT A STATE.
  The three inspector pages head the column `Customize` on every card and say
  which one they are on with the PANEL they draw, so those checks read the
  visible `.tool-panel`'s `data-style` -- excluding `shared`, which is always
  showing. A Discussion card has no panel of its own, so there the truth is
  "no style panel, the shared one showing". That is the truer check and this
  repository's own recorded lesson: a test that asserts a label where it
  means what was drawn is the fault this records.
- **FOUR OF MY OWN CHECKS WERE VACUOUS AND BITE TESTS FOUND THEM**, which is
  why the rule is written down rather than assumed: A CHECK THAT CANNOT FAIL
  IS NOT A CHECK. `openTabs()` read `classList.contains('is-empty')`, so with
  the CSS rule renamed away every tab rendered and the check still passed --
  the JS was still MARKING them. And the `data-off` check needed THREE
  corrections before it bit: a group the sync loop actually visits (it reads
  `[data-styles]`, and `.ctl-font` carries none), a sync that actually runs
  (`select(current())` is a no-op while `current` is -1), and a position
  after the gradient section rather than inside it. Both are the suite
  committing the fault it exists to catch -- reading state where it means
  pixels.
- **EVERY RECORDED HASH AND ALL FOURTEEN DEFAULT EXPORTS ARE BYTE-IDENTICAL**,
  captured before a line was edited and re-hashed after. Nothing in this work
  touches a layout, a measure, a face or a draw call: `a14fcf56d18e9ea3`,
  `dadee5dc637029f2`, `3944407463`, `c2fa0c9799848332`, `275844263992ebdb`,
  `2eff58d4ca55a314` and the rest.
- THE PERMANENT RULES this component is built on:
  - A tab is a CSS filter on `data-tab`; `hidden` means "not on this card"
    and nothing else, so the two never race.
  - A control's tab follows what it CHANGES -- the ground, the type, or an
    object on the card -- so a new one places itself with one attribute.
  - A tab with nothing in it for this card is not shown, and the active one
    falls back rather than leaving the panel blank.
  - The inspector's look reaches the inspector only; `assets/toolbox.css` is
    untouched and a test reads the file to say so.
  - Room comes from the layout, never from compressing what is in it: 32px
    rows and 150px sliders are floors.
  - The element ids do not change, so a toggle is the same checkbox restyled
    and every engine binding survives the move.
  - A suite asks whether a card OFFERS a control, never whether it is on the
    tab currently drawn.

## The Artkit interface

- THE PRODUCT IS **TODAY ARTKIT** on screen -- every title, the home page's
  heading, both workspace headers and the footers. The repository, the
  folders and the internal identifiers still say toolbox, deliberately: a
  mechanical rename would churn every file and bury the changes that matter.
- THE APPLICATION'S BRANDING IS SUPPLIED ARTWORK, in `assets/artkit/`:
  the ARTKIT lockup and the home and download icons, with the three files
  as delivered kept untouched in `source/` and `build-icons.py` beside them
  writing what the interface draws. Same pattern, and the same reason, as
  `assets/logo-black.build.py` and `assets/food/build-logos.py`.
  The icons needed CROPPING more than resizing: about **70% of each 3753x3433
  file is transparent padding**, so pointed at the page unchanged each glyph
  would render a fraction of its box and sit off its own centre -- exactly
  the fault the Social Card's lockup note records. They are cropped to their
  ink, squared about that ink's centre so the two sit on one optical axis,
  and written at 96px against a 34px control.
  The lockup is sized by its HEIGHT and the width derived: at a round 720
  wide the height rounds 99.28 to 99 and the artwork comes out 7.273:1
  against its own 7.252, a 0.3% stretch. At 718x99 it is 7.253. The 720x98
  the two CANVAS lockups share is a canvas constraint -- `logoRect()` must be
  identical for either -- and this file is never drawn on a canvas.
  Nothing is recoloured or redrawn, and nothing needed to be: the icons
  arrive as **#652e84**, which is `--purple-600` exactly, and the lockup as
  black plus **#ff503c**, the brand coral. `build-icons.py` prints each
  file's inks so a resupplied asset can be rechecked rather than assumed.
- THE LOCKUP IS ONE PIECE OF ARTWORK and carries the page heading by itself,
  so the header has no word beside the mark and `.app-name` is gone; the
  heading is the image's `alt`. It replaces the mark-plus-word wherever the
  application names ITSELF -- the home page's band and both workspace
  headers. A page whose band carries its OWN name (Social Templates,
  Editorial Templates, TODAY Food) keeps the TODAY mark and its word, because
  that is a page name rather than the product's branding. The marks inside
  the graphics -- `assets/logo.png`, `assets/logo-black.png`, `assets/food/`
  -- are untouched by any of this and must stay that way.
- EXPORT IS WHITE WITH A PURPLE EDGE, which follows from the artwork: the
  supplied download icon is solid purple, and on the near-black pill the
  button used to be it barely read. White with a purple border and a purple
  label uses the icon exactly as delivered rather than tinting it, and the
  button is still the only thing hard right in the bar. `.btn-ink` had no
  other caller and was replaced rather than left behind.
- THE DESIGN SYSTEM IS `assets/toolbox.css` AND NOTHING ELSE. The grounds,
  surfaces, the one shadow and the control primitives live in its token
  block and the `THE ARTKIT CONTROL PRIMITIVES` section at the foot. Every
  value is DERIVED FROM THE RAMPS ALREADY THERE -- the lavender ground is
  the brand's own purple a few per cent over white -- so the interface
  cannot drift away from the palette the graphics are made from.
  The primitives style elements the tools ALREADY USE: a bare
  `input[type="range"]`, a checkbox, a `<button>` carrying `.btn`. That is
  what let the redesign reach the five editorial tools and Split Image
  without touching one of their layouts: they were already using the
  elements, so they inherited the look for nothing.
- SELECTION IS PURPLE AND ACTION IS CORAL, and that is the whole of the
  colour logic: `--select` says "this is the one you are on", `--accent`
  says "this does something". They are named by ROLE rather than by hue, so
  a control reads its meaning. Five rules used to tick checkboxes in coral
  and were changed; if a new control needs a selected state, it takes
  `--select` and no decision is required.
- ONE SHADOW, `--shadow`, and no second heavier one to reach for. Depth in
  this interface is carried by GROUND AGAINST SURFACE -- a white panel on
  the lavender wash -- which is what the reference asks for and what keeps
  it from looking like a dashboard.
- SLIDERS WERE NEVER STYLED until the redesign: every range in the toolbox
  was the browser's own control, which is why the gradient pair looked
  unrelated to the buttons beside them. One rule now, and WebKit needs its
  thumb declared separately and takes no shorthand, so there are two blocks
  rather than one.
- THE SEGMENTED CONTROL IS A TRAY WITH A PILL IN IT, not a row of divided
  cells, and its padding is **2px with 1px between pills** rather than
  anything roomier. That is load-bearing: the Headline toolbar's 24-column
  grid was derived from what these controls RENDER at (Place 160, Align
  98), so a tray that costs more pushes Place past its column. Measured at
  170 with a 3px tray, 166 with this one.
- THE BAR IS THE WHOLE HEADER ON EVERY WORKSPACE. It was the whole header on
  all eleven pages until the library pages took the application shell below
  -- a deeper header over a persistent sidebar -- so what follows now governs
  the nine pages that hold a canvas. It was asked to
  be one shell everywhere -- the two workspaces had it and the other nine
  pages carried a `.brand-band` and a `.home-link` pill instead, two shells
  for one product -- and then asked to be ONLY that. It holds the lockup and
  the way home at the left, Export hard right where there is something to
  export, and NOTHING between them, on all eleven pages. It WRAPS at phone
  width rather than overflowing.
  WHAT WENT, and it went by request after being looked at: the bar's own
  CENTRE SLOT, which carried a template's name in Source Sans 3 Black at the
  lockup's 26px and `&lsaquo; back` on the two landing pages; the lavender
  `.brand-band` under it, the TODAY mark plus a page's own word; and
  `.page-intro`, the line of explanatory copy under that. The bar says where
  you are, the page's own content says what it is, and neither repeats the
  other. The two landing pages are the bar and their grid of tiles, nothing
  else -- which was confirmed before it was built, not assumed.
  So there is NO CONTROL THAT NAMES A PAGE anywhere in the shell, and that is
  the rule rather than an omission. Do not re-add a title, a band or an intro
  as a missing feature; all of it is in the history.
  THE LOCKUP IS THE HEADING, on every page. `h1.brand-word` in the band and
  `h1.app-title` in the bar were the `<h1>` on nine of the eleven pages, so
  removing both would have left them with no heading at all; `.app-brand` is
  the `<h1>` everywhere now and the mark's own alt text, "TODAY Artkit", is
  the name. That is the pattern the band itself used where a page's name WAS
  the mark (`h1.brand-band-title`), and it costs no box: `.app-brand` sets
  `margin: 0` over a block-level image, measured at 58px before and after.
  THE MARKUP WAS WRITTEN INTO EACH PAGE rather than built by a script, on the
  grounds that a landing page has no canvas and no reason to need JavaScript
  to show its own header. THAT IS REVERSED for the library pages -- see THE
  ARTKIT TEMPLATE LIBRARY below, which says why. It still holds for the nine
  WORKSPACES, whose bar is markup as it always was.
  EVERY BAR IS 58px, and `.app-header-inner` carries a `min-height` to make
  that true of the home page, whose bar holds only the 26px lockup and would
  otherwise stand at 48. 58 is the depth the bar already had -- the 36px
  Export button, 10px of padding each side, two borders -- and everything
  here is border-box, so the rule is the whole 58 and not the 36 of its
  contents. It is also what the card's height budget is measured against, so
  the cards are still 504x630 and 480x600.
  `.app-header + .page-shell` is what keeps a page's content clear of the
  bar, and it names `.tool-main` TOO. The intro's `<header class="page-shell">`
  used to be the bar's neighbour on a tool page; with it gone the neighbour
  is `.tool-main`, which carries no top padding of its own, and without the
  second selector every editorial tool's first control sat against the bar.
  The two workspaces need neither -- `.builder` has its own.
- EXPORT REPLACED EVERY TOOL'S OWN DOWNLOAD BUTTON, and the mechanism is that
  THE IDS DID NOT CHANGE. Each editorial tool had an `.export-panel` holding
  `<input id="filename">` and `<button id="downloadBtn">`; the panel is the
  workspaces' `<dialog>` now and its field and button carry those same two
  ids, so every engine's existing `filenameInput.value` read and
  `downloadBtn.addEventListener` bind to the dialog instead and NOT ONE LINE
  of `calendar/app.js`, `trivia-tease`, `word-explain`,
  `tease-image-branding-kit` or `split-image` changed. The dialog must sit
  ABOVE THE SCRIPT TAGS, the rule recorded below: the engines read
  `#filename` at boot.
  THE CALENDAR'S EXPORT WAS A WHOLE TAB rather than a section -- a `.tab`
  button and the `.tab-panel` holding the panel -- so both went; leaving the
  panel's tab behind would have left an empty one. Safe because
  `calendar/app.js` wires the tabs generically on `data-tab`/`data-panel` and
  names no tab anywhere, which the suite checks by switching the three that
  remain.
- `assets/export-ui.js` IS THE DIALOG'S BEHAVIOUR, once, for all eight tools:
  opening, closing, Escape, Enter, and the date prefilled with the caret in
  front of it. The two engines each held a copy and have dropped theirs. It
  binds BY ID rather than by argument, which is the same fact that let the
  panels be swapped, and it SELF-WIRES on `DOMContentLoaded` so a tool whose
  JS was not touched needs no call -- and that timing is the point rather
  than a convenience: every engine attaches its `#downloadBtn` handler while
  the page is parsing, so the close below is the LAST listener on the button
  and the file is written before the dialog goes.
  `closeOnDownload` is OPT-IN and must stay that way: the Carousel Builder's
  handler can DECLINE to write a file -- it asks before exporting a card with
  copy missing from it -- so it closes the dialog itself, after its own
  guard. Closing from the shared file would take the dialog away on the "no".
- THE LOCKUP IS ITSELF A WAY HOME, and the round home icon STAYS beside it:
  a mark that goes home plus an explicit control is the ordinary
  site-header pattern, and the icon is what a writer looks for. Two links
  to one destination, named "TODAY Artkit" by the image's own alt and
  "Artkit home" by the icon's label, so no second label was invented and
  `h1.app-brand` is still the heading.
  THE AFFORDANCE IS OPACITY AND NOTHING ELSE, which is load-bearing rather
  than a taste: the bar's DEPTH is what the card's height budget is
  measured against, so a link that padded or boxed the anchor would cost
  the canvas pixels -- measured, the bar is 58 with the lockup at 26 and
  the cards 504x630 / 480x600, before and after. The brand also sits
  against the bar's own `border-right`, where a `--select-tint` box like
  the icon's would read as a button crammed into that rule. No focus rule
  was added: `:focus-visible` already gives every focusable element the one
  ring, and an outline takes no layout space.
  The ROOT home page's own lockup is NOT linked -- it is already home --
  and the landing pages carry the TODAY mark with their own word plus a
  `.home-link`, not this.
- AND A BACK ICON SITS BEFORE THE HOME ICON, on the nine WORKSPACES only.
  Back then home is a browser toolbar's own order and puts the more-used
  control first; the library pages have none, because a sidebar that says
  where you are and breadcrumbs that lead up are already two ways back and
  a third would go nowhere new. `tests/artkit-ui.js` checks that half.
  A PIECE OF HISTORY TO KEEP STRAIGHT, because it reads as a reversal and
  is not: a `‹ back` TEXT LINK lived in the bar's own CENTRE SLOT on the
  two landing pages and went with that slot, by request, which is why
  `.app-back` was pinned as GONE in `tests/landing.js`. This is an ICON in
  the LEFT group on the WORKSPACES, asked for by name afterwards. The class
  is reused and that one assertion re-pointed; `.app-centre` and
  `.app-title` stay in the gone list, so the centre slot itself is still
  gone and the rule above -- NO CONTROL THAT NAMES A PAGE -- is untouched.
  Back is not a name; it is a direction.
  THE REFERRER IS TESTED AGAINST THE SITE ROOT AND NOT THE ORIGIN, which is
  the whole of why this is right on GitHub Pages: the repository is served
  under a PROJECT SUBPATH, the same fact `ArtkitRegistry.url()` exists for,
  so a referrer of the user site's own root is OUTSIDE Artkit and must not
  be returned to. The root is derived from the slot's own `data-root`, so
  each page declares its prefix exactly once, as `#appSearch` beside it
  does. Measured with a real second ORIGIN rather than a second path --
  `127.0.0.1:8000` and `localhost:8000` serve the same files, so a link
  from one to the other is a genuine cross-origin arrival: the referrer
  reads `http://127.0.0.1:8000/` and back correctly stays on localhost.
  `history.length > 1` IS PART OF THAT TEST rather than a nicety: a tab
  opened with target=_blank carries a referrer and has nothing to go back
  to, so `history.back()` there would do nothing at all -- a live control
  that does nothing is the fault the Discussion card's two gates record.
  WITH NO HISTORY IT GOES TO THE TEMPLATE'S OWN SHELF, resolved from the
  REGISTRY and never written into a page -- and that is not tidiness: a
  relative `../index.html` would get two of the nine WRONG. `split-image/`
  sits at the repository root and belongs to TODAY.com, and
  `editorial-templates/calendar/` belongs to START TODAY rather than to the
  section its folder is named after. The registry already knows both, so
  adding a template is still one record. Nothing in the registry claiming
  the page falls back to the Artkit home, so the button is never dead.
  THE TITLE SAYS WHICH ANSWER WILL RUN -- plain `Back` with history, `Back
  to Social` without -- so the control never lies about where it goes. It
  is decided at load, because the referrer and the history length are both
  known then.
  IT IS A `<button>`, NOT AN ANCHOR, because the destination is not known
  until it is pressed and an href would have to claim one of the two
  answers. THE GLYPH IS DRAWN, exactly as the search field's magnifier is
  drawn two elements along in the same bar -- a 24 viewBox, `fill: none`,
  `currentColor` at width 2, round ends, `aria-hidden` -- so the supplied
  PNG set stays the three files it is and nothing is recoloured. That moved
  `tests/landing.js`'s drawn-glyph count from one to two, which its own
  comment already anticipated.
  IT COSTS THE BAR NOTHING, measured rather than assumed, because the bar's
  depth is what the card's height budget is measured against: with the slot
  shown and with it hidden the inner bar is **58** at 1440, 1280, 1152 and
  820 and **150** at 390 -- identical both ways, the 150 being the wrap the
  bar already had -- and the cards are still 504x630 and 480x600. It shares
  `.app-home`'s 34px box, radius, dim ink and `--select-tint` hover in ONE
  declaration, so the pair cannot drift; the small reset the rule carries
  is only what a button needs and an anchor does not.
  `assets/artkit/back.js` SELF-WIRES on `DOMContentLoaded` like
  `assets/export-ui.js` and self-mounts like `ArtkitSearch.mount()`, so no
  engine was touched and no page needed an init call -- which is also what
  says every recorded hash and all six default exports are byte-identical.
- THE LEFT COLUMN HOLDS THE CARD TYPES and the thumbnails are a FILMSTRIP
  under the canvas, which is the supplied reference's arrangement and not
  the one the brief's own section 3 described; the reference won, by
  request. Both are `assets/carousel.js` and `assets/carousel.css`, shared,
  so the move was one change for two workspaces -- the component was always
  handed its container rather than going to look for one, which is what
  made that possible.
  The strip's thumbnails are **76px**, and that number is measured against
  the height budget rather than chosen: the strip costs the canvas its own
  height, and at 76 the strip is 112px tall and the card is 504x630 at
  1440x900 -- EXACTLY what it was before the redesign. The Cooking Club
  card is likewise still 480x600. The move was made to cost the card
  nothing and it does.
- The card's height budget is `calc((100vh - 270px) * 0.8)` on the Builder
  and 300 on Cooking Club, and both constants came out UNCHANGED by the
  redesign for a reason worth knowing: the style bar left the centre column
  (which gives height back), the filmstrip arrived under the canvas (which
  takes it), and the download row left for the header (which gives it
  back). They cancel. What must stay above the fold is the FILMSTRIP now,
  where it used to be the download row.
- STACKED, THE CARD COMES FIRST. Below 1040px the three columns stack, and
  in source order the card-type panel -- tall, now that it is a grid of
  tiles -- pushed the canvas 1165px down a 1000px screen. `order` on the
  three columns puts the canvas first: what you are working on, then what
  you could start, then the controls.
- THE EXPORT IS A NATIVE `<dialog>`, opened from the header. Escape, the
  backdrop and the focus trap are the browser's rather than three more
  listeners to keep in step. It MUST SIT ABOVE THE SCRIPT TAGS in the
  markup -- the engine reads `#filename` at boot, and with the dialog after
  the scripts it found null and the whole workspace failed to start.
  Opening it downloads nothing; the download handler itself is untouched,
  so the same sanitising, the same quality 1 and the same clipped-copy
  confirm all still run. Verified the way it matters: all six default cards
  export BYTE-IDENTICAL through the dialog to the files they produced
  before the redesign.
- THE DATE IS ALREADY IN THE BOX. The newsroom names a file
  `subject-initials-YYMMDD`, the dialog says so above the field with the
  team's own example, and the date is the one part of that the tool knows --
  so it is filled in and the CARET IS PUT IN FRONT OF IT, which on an
  untouched field is position 0. The writer types the subject and their
  initials and the name completes itself. That replaced `select()`, whose
  whole point was that the first keystroke replaced the value: with a date
  in there, select-all would have thrown it away.
  It is computed when the dialog OPENS and never at load, because a
  workspace left open overnight would otherwise export yesterday's date, and
  only the tail THIS PAGE put there is ever rewritten -- `autoTail` is what
  remembers it, so characters the writer typed are never touched and
  reopening cannot stack a second date on a name. Both engines carry their
  own copy, as they already do for the dialog's wiring; `card-core.js` is
  shared by the two Food cards and not by the Builder.
  The sanitiser gained ONE thing for it, `.replace(/^-+|-+$/g, '')`: a
  writer who types nothing downloads `261216.jpg` rather than `-261216.jpg`.
  The placeholders and the `social-card` / `cooking-club` fallbacks are
  untouched and still answer a field that is cleared.
- THE GRADIENT HAS ONE COLOUR, `GRAD_BASE`, and the eyedropper and the Auto
  chip that used to choose it are gone by request. The value is
  `--blue-200`, the card's own ground, and that is the whole reason it is
  this value and no other: with no photograph the card ALREADY blended its
  scrim from exactly this, so the reference design is byte-identical before
  and after -- rgb(98,112,122) at the design's 0.70, the number the suite
  has always asserted. What did change is a card carrying a photograph: its
  scrim is that cool grey now rather than one sampled from the picture,
  which is what "one approved colour" means. `gradNeutral()`,
  `gradSoftness()`, `gradOpacity()` and the Place-derived placement are all
  untouched. There is no saved project anywhere in the toolbox, so no old
  card can carry a picked colour; `setState()` simply ignores one.

- Tests live in `tests/`, committed, and are run against a local
  `python3 -m http.server` as plain `node tests/<name>.js` — no runner, no
  build step. They were kept in a temporary directory until it was cleared
  and took every one of them with it; that is why they are in the repository
  now. `tests/README.md` says how to run and how to write one. The hashes
  they assert are the ones recorded here: if a test and this file disagree,
  one of them is wrong, and which matters more than making the test pass.
- `social-templates/social-card/` is the **Carousel Builder** now: a workspace
  of many cards around the same single card engine. `app.js` renders the card
  and binds element ids, never a layout, which is why the workspace could be
  built around it without forking it — keep it that way. `carousel.js` owns
  the cards, the rail, the style selector and the toolbar slot, and reaches
  the card only through `window.__card`.
- Deleting a card is per card, never "the selected one": the trash carries a
  card id, because the list shifts under those buttons and an index would
  delete whichever card moved into that slot. Deleting an UNSELECTED card
  must not call `setState` — the engine holds edits newer than that card's
  last snapshot and reloading would throw them away; deleting the SELECTED
  card must snapshot it first for the same reason, or undo brings back a
  stale copy. Undo holds the removed card until the next card operation
  rather than for a number of seconds.
- The editorial line-breaking pass has no UI and should not be given one
  back: it is gated on a genuine fault (a one-word last line under 45% of the
  longest, or any last line under 30%) and does nothing otherwise, so the old
  Typeset checkbox could only ever turn a good break into a widow. `typeset`
  stays `true`, `window.__card.setTypeset()` stays for the suite, and every
  reference to `typesetToggle` guards on the element being absent.

### The headline's phrase-aware typography

- THE DIVISION OF LABOUR IS THE WHOLE OF WHY THIS IS SAFE, and it is one
  line: **`polishLines()` STAYS LINE-COUNT PRESERVING, and the SWEEP is the
  only thing allowed to move the size.** Polish ranks arrangements WITHIN a
  size; `chooseLayout()` compares whole compositions ACROSS sizes. Nothing
  added below can disturb a baseline or a gap from inside the polish pass,
  which is what `breakCandidates()`'s own note protects.
  AND THE PASS IS STILL GATED. Copy whose greedy setting has no fault is
  returned untouched at the size the sweep already picked, which is what
  leaves every card made before this one exactly where it was.
- A SHORT INTERIOR LINE OF SEVERAL WORDS IS A FAULT, and until this was
  asked for the engine could not see one: `isolatedCount()` counts WORDS
  before it measures, so a two-word line at 56% of the longest was invisible.
  The screenshot that prompted the work is exactly that -- `This is your
  headline / text. Notice / it kerns for you.`
  `shortMid()` is the question asked beside it, and the two are deliberately
  separate functions rather than one widened one: `isolated` is an existing
  fault and is left as it was, so every decision this engine has ever made
  still stands.
  **`TYPESET.midFrac` IS 0.60 AND IS MEASURED**, not carried over from
  `isolatedFrac` because the number looked familiar. Over a twenty-headline
  corpus the short interiors that read as faults cluster at **0.47 to 0.58**
  -- `The recipe is` 0.47, `A new era` 0.52, `A Decision on` 0.56,
  `text. Notice` 0.56, `The best new` 0.58 -- and the ones that read
  correctly start at **0.66**: `Fifteen of the most` 0.70, `It took nine
  years to` 0.80, `He said no. Then he said` 0.86. An eight-point gap with
  nothing in it, so one threshold serves both word counts.
- `headFault()` IS THE TRIGGER AND NEVER THE FILTER, which is the part that
  would be easy to get wrong. `lineFault()` is the HARD FILTER inside
  `polishLines()` -- a candidate carrying one of its faults is thrown away --
  so widening IT would mean copy with no cure for the new fault losing the
  cure it already had for an old one. `headFault()` is read in two places
  only: whether the pass bothers to look, and whether the sweep considers a
  smaller size. Nothing is ever filtered on it.
- PUNCTUATION IS A PREFERRED PLACE TO BREAK, and NO NEW BREAK OPPORTUNITY
  WAS NEEDED for it: punctuation attaches to the word in front of it, so
  `breakOps()` already offered the break after `text.` -- only a cost that
  prefers it was missing. `sentenceEnds()` counts interior lines that finish
  a sentence and is MAXIMISED; `splitSentences()` counts lines carrying a
  sentence end inside them and is minimised. Both are ranking terms, so no
  copy that is currently left alone starts being rewrapped.
- THE RANK KEY, worst fault first: short interior lines of any word count,
  then sentences left split, then sentence ends gained (the one term carried
  negated), then the function-word ending this pass has always ranked on,
  then the rag. Geometry is last, which is this repository's standing rule --
  where geometry and an editorial preference disagree, geometry wins.
- THE SHAPE A BLOCK SHOULD MAKE DEPENDS ON HOW IT IS SET, and `raggedness()`
  was blind to it -- measured over the corpus, every centred headline and its
  left-aligned twin came out with identical lines. Centred type reads as a
  SILHOUETTE, so the symmetric squared shortfall is right for it and is
  unchanged; left-aligned type reads as a RAG down one edge, where a line
  LONGER than the one above it is what reads badly, so the left case adds a
  small penalty per rising step (`TYPESET.ragRise` 0.5). It is read from the
  same `alignLeft()` every other reader uses -- guard the reader, never fork
  the file.
  IT IS A TIEBREAKER AND MEASURABLY SO: over a 717-arrangement random search
  it changes **6** decisions, 0.8%, and over the real twenty-headline corpus
  it changes NOTHING. That is recorded rather than hidden, because a term
  that never fires would have no business shipping and this one does fire:
  the worked example in `tests/card-typeset.js` turns an ascending
  478/656/794 into a descending 812/611/505.
- A SMALLER SIZE MAY BUY A BETTER BREAK, which the headline card's sweep
  could not do: it took the largest size reaching three lines and stopped
  looking. There are TWO TRIGGERS and they are deliberately unequal, because
  what they are worth is not the same.
  A **FAULT** may walk to the floor, which is the shape the serif branch
  already had: a short interior line is broken and is worth whatever it costs
  to fix. The candidate must carry no fault at all and must lift the worst
  interior line by `TYPESET.stepGain` **0.08** -- the Commercial Break
  ladder's own `CB_HEAD_EVEN_GAIN`, so "what an improvement has to be worth"
  means the same thing on both cards. Measured, every step the corpus takes
  clears it several times over: 0.56 -> 1.00, 0.52 -> 1.00, 0.58 -> 1.00,
  0.47 -> 0.82.
  A **SPLIT SENTENCE** may spend `TYPESET.stepSpan` **10** points and no
  more -- the Commercial Break headline's whole ladder (88 to 78), the
  approved limit on what display type may lose, and the same proportion of
  this card's own 90. It must land the breaks on the sentences
  (`splitSentences` 0, `sentenceEnds` at least 1) and must never buy that
  with a worse rag.
  THAT BOUND IS WHERE THE TWO CASES DIVIDE, measured: `This is your headline
  text. Notice it kerns for you.` is SIX points from its sentence-aligned
  setting and takes it, coming out as `This is your headline text. / Notice
  it kerns for you.` at 84; `She left the show in 2019. Here is what she is
  doing now.` is SEVENTEEN points from its own and is already balanced at 90
  (worst interior 0.88), so it keeps the larger type and the split. That is
  "preserve the largest approved font size when the composition is already
  balanced" deciding it when the two rules disagree.
  The first accepting size wins, so the drop is always the smallest one that
  works. Cost measured at **8.7ms** worst against the ~37ms keystroke budget,
  so no further bound was needed; the heaviest case is the one that searches
  the whole span and declines.
- WHAT IT COST, over the corpus: SIX of twenty headlines moved and fourteen
  did not, including the already sentence-aligned question, the good
  descending rag and the template's own copy. All six default compositions
  sit at worst interiors of **0.91 / 0.88 / 0.93 / 0.97 / 0.67** -- every one
  above `midFrac`, which is what says the widened trigger cannot reach a
  recorded card and why `a14fcf56d18e9ea3`, `dadee5dc637029f2` and the six
  default exports are byte-identical across all of it.
- THE EYEBROW, THE HEADLINE AND THE DEK TAKE THE WRITER'S OWN BREAKS now,
  through `data-breaks` and the clean-text model the Commercial Break card
  already had. `setLines()` is the one function that splits a block on its
  hard breaks and wraps and polishes each piece on its own; `hardSplit()` and
  `wantText()` were the CB card's `cbHardSplit`/`cbWantText` and were renamed
  and moved beside `wrap()` when they came to serve both families. With no
  break in the text every one of those evaluates to the expression it
  replaced.
- THE BREAK THE WRITER ASKS FOR MAY ALREADY BE DRAWN, and this is the fault
  the Enter key had on EVERY block that holds the writer's breaks -- the
  Commercial Break card's included. A caret at the end of a wrapped line, or
  at the start of the one under it, sits against a newline the CANVAS wrote,
  which is identical on screen to one the writer typed. Measured: with the
  caret at the end of `know`, the model came out `...know \nabout...` -- a
  stranded space in front of the break, because the splice maps that position
  back to where the space still lives in `clean`; and with the caret at the
  start of the next line the key was silently refused by the `'\n'` guard, so
  the writer could not make that break survive a reflow at all.
  `promoteSoftBreak()` turns the soft break into the writer's own instead:
  ONE character in `clean` changes from a space to a newline, nothing is
  added or removed, so `clean` and `display` stay the same length and every
  caret offset stays one to one.
- AND ENTER ABSORBS ITS SPACE ON EITHER SIDE OF THE CARET. The backward half
  was the Food card's rule and was all that existed; measured, a writer
  putting the caret at the end of a word got `Everything we` over ` know
  about…`, with the space stranded at the START of the second line, where it
  shifts a centred line by half a space and widens a Commercial Break box
  past its own ink. `charAfter()` and `eatSpaceForward()` are the mirror of
  `charBefore()` and `eatSpaceBack()`.
- A SAVED TODAY CARD ALREADY CARRIED THE CANVAS'S BREAKS, and the reasoning
  that says it could not is wrong and is easy to reach -- it is written down
  here so nobody reaches it twice. Enter was inert on these three blocks
  before `data-breaks`, so it LOOKS as though no record can hold a newline in
  them. But `syncEditableBreaks()` has always written the canvas's chosen
  SOFT breaks into the overlay as real newlines, and `getState()` stored the
  overlay's markup -- so every TODAY card ever saved holds yesterday's
  wrapping in its copy. It was harmless while `inlineParas()` collapsed it on
  the way back in; read through the model it comes back as the writer's own,
  which is this file's recorded regression arriving through the STORE instead
  of through the key.
  `fixLegacyHeadBreaks()` collapses those newlines ONCE, keeps the originals
  as `headLegacyText` and writes a `headBreaksFixed` marker so a corrected
  card is never corrected twice and a break typed from today survives. NOT
  gated on a style, unlike `cbFixLegacyBreaks()`: these three blocks exist on
  every card this engine makes, merely hidden on the styles that do not draw
  them.
- TWO HAND-WRITTEN LISTS WENT STALE and are derived now, which is the mistake
  this repository has already made twice. `setState()` listed the blocks to
  reseed and had never included the Discussion card's two, so their models
  kept the PREVIOUS card's text across a switch; it reads `data-breaks` off
  the markup instead. And `getState()` stored `innerHTML` for the TODAY
  blocks while calling `cleanHTML()` only for the Commercial Break ones --
  which is what let the canvas's breaks reach the store. Every block goes
  through `cleanHTML()` now, and it hands back a plain `innerHTML` for one
  that takes no breaks, so it is one rule rather than a list.
- WIDOWS IN A LIST AND IN A CAPTION ARE STILL NOT CHASED, and this changes
  nothing about that: `polishLines()` runs on the HEADLINE only. The body,
  the meme captions and the Commercial Break blocks that wrap themselves are
  untouched, for the reason recorded under each -- their breaks must be the
  greedy ones CSS makes or the caret leaves the glyphs.
- There is no floor of one card. Deleting the last one empties the carousel
  and loads `emptyDoc()` — `blank()` with the text fields cleared — with
  `current` at `-1`. Every path that touches `cards[current]` has to survive
  that: `select`, `addCard`, `undo` and `captureThumb` all guard on it. That
  `current === -1` state is now the provisional card below, so the blank left
  by the last deletion arrives in the rail with its plus.
- A card is in the carousel only when it has been kept on purpose.
  `cards[]` holds COMMITTED cards; `temp` holds the provisional one and is
  non-null exactly when `current === -1`. A style button previews — it
  starts a provisional card, swaps the live one where it stands if the style
  differs, and does nothing at all if it does not, so no amount of clicking
  piles cards up. Two things commit: the floating plus on its thumbnail, and
  the first edit. Committing is ONE-WAY — typing a character and deleting it
  again does not hand the card back. Selecting a committed thumbnail drops
  the provisional card, which costs nothing because anything done to it would
  already have committed it. The workspace opens on one, so a session never
  begins by putting a card nobody asked for in the carousel.
- "The user started working on it" is ONE comparison, not a list of
  listeners: `signature()` flattens the state the engine already hands back,
  and `maybeCommit()` compares it on the debounced `window.__cardRendered`
  hook that refreshes thumbnails. That catches typing, an upload, a bubble, a
  colour, the logo, a gradient slider, alignment, placement, the show toggles
  and the proofreader's Accept — including controls a hand-written list would
  miss, and anything added to the card later. Renders that are not edits — a
  font landing, a resize, a selection — leave the signature identical. A new
  field therefore has to join `getState()`, which it must anyway, and nothing
  else.
- THE SERIES SURVIVES THE TAB, and `assets/store.js` is the whole of it --
  shared by both workspaces, which name their own drawer (`carousel-builder`,
  `cooking-club`) because a Builder series and a Cooking Club series are
  different work. There IS a saved project now; the gradient note's "no saved
  project anywhere in the toolbox" is about a picked colour and stays true of
  one, because `setState()` still ignores it.
  INDEXEDDB RATHER THAN localStorage, measured rather than preferred:
  localStorage holds about 5MB of TEXT and a photograph has to be base64'd to
  go in it, so ONE 4MB phone picture is over the limit before any card is
  saved. IndexedDB takes a Blob as bytes.
  THE PICTURES ARE THEIR OWN FILE'S BYTES wherever those bytes exist: the
  five places either engine turns a file into an image now call
  `CardStore.rememberSource(img, file)`, so the blob rides on the decoded
  image and every record that holds the image holds its source for free --
  `getState()`, `panelState()` and every field that reaches them are
  untouched. Where there is no file (a card built from a data URL, a bubble's
  thumbnail canvas) the bitmap is re-encoded as PNG, which is LOSSLESS, so
  the pixels are safe either way; the original is preferred because a
  photograph as PNG is several times its own JPEG. `tests/card-store.js`
  asserts the export is byte-identical across a reload, which is what says
  neither path quietly re-encodes. Measured with a real 3000x2000 JPEG: the
  file is 4385KB and the store grows by 4356KB, which is the file's own bytes
  and not a re-encode of them; the save cost 3ms and the restore 2ms.
  THE WALKER IS WHY THERE IS NO LIST TO GO STALE. `freeze()` / `thaw()` walk
  the state and swap any live image for a content-addressed marker, so the
  background photo, two bubbles, the inset image, the social comment, four
  meme panels and seven cover tiles are all covered without being named --
  the same reasoning as `blankDoc()` and `signature()`, and the mistake this
  repository has already made twice.
  The key is a SHA-256 of the bytes, cached on the image, so the same
  photograph on six cards is stored once and hashing does not run on every
  debounced save. A sweep after each write deletes blobs nothing references,
  and it reads the OTHER workspace's record too -- one blob store, two
  drawers.
  COMMITTED CARDS ONLY. `temp` is a preview nobody worked on; saving it would
  put a blank card in the rail on every reopen, which is the complaint the
  provisional card exists to answer.
  A RESTORE NEVER TAKES WORK AWAY. It replaces the opening provisional card
  and nothing else: if the writer has already typed -- the store is slower
  than they are -- what they are doing wins and the saved series is left
  where it is. A record carries its own version and an unknown one is
  discarded WHOLE, because half a restored card is worse than a blank
  workspace: the writer cannot see what is missing.
  AN IDB TRANSACTION CLOSES THE MOMENT IT YIELDS on anything that is not one
  of its own requests, so every request is issued synchronously and gathered
  afterwards; the hashing, the blob reads and the image decoding all happen
  before or after a transaction, never inside one. Do not "tidy" an `await`
  into the middle of one.
  AND THE WORKSPACE OPENS WITHOUT IT. A private window, blocked site data or
  a locked-down browser gives no store at all; every call is wrapped and the
  tool works exactly as it did before, it simply does not remember. The suite
  checks that by taking `indexedDB` away before the page's own scripts run.
  Known limits, stated rather than discovered: it is per-browser and
  per-computer, not sync; two tabs on one workspace overwrite each other,
  last write wins.
- DELETE ALL CLEARS THE SERIES AND ASKS FIRST, in the rail's own message row
  rather than a browser alert -- the row `renderUndo()` already owns, and the
  question the per-card trash already asks in place, with Escape and an
  outside click both taking it back. It loads `emptyDoc()`, the same cleared
  document deleting the LAST card loads, so the two routes cannot drift. The
  tile is the Add tile's own box: the strip's height is what the card's size
  is budgeted against, and the card is still 504x630 and 480x600 with it
  there.
  IT WAS CALLED "NEW" FIRST and that was worse, by request: beside the `+`
  tile it read as a second way to ADD something. It says "Delete all" rather
  than "Delete" for the matching reason -- the per-card trash deletes too, so
  a bare word next to it would read as the card you are on. The identifiers
  followed the label (`deleteAll`, `askDeleteAll`, `pendingAll`) rather than
  being left to mean the opposite of what the control does: they were one day
  old and in four files, which is not the churn the repository's
  keep-the-old-name rule is about.
  Its hover is CORAL and must sit AFTER `.add-card:hover` in the stylesheet
  to win -- equal specificity, so the order is the whole mechanism. Coral is
  what the per-card delete confirmation already uses, so the two destructive
  controls agree, and the label is a `<span>` so it is ONE flex item: a bare
  text node beside a `<br>` would be two, and the line would break where the
  box did rather than where the words do.
- The rail's `+ Add card` with a provisional card live COMMITS that one
  rather than adding a second blank beside it; with none live it adds a
  committed card as it always has. `addCard()` still hands over the
  template's sample copy, which is what the default-card hashes are taken
  from.
- One engine, one live card. A page can hold exactly one instance of the card
  because it binds ids, so a second card is a second state object, not a
  second renderer: `getState()` / `setState()` swap the whole document in and
  out. Add a field to the card and it must join `getState()`, or that field
  will leak from one card to the next.
- The Headline toolbar is ONE surface in a 360px track, laid out as a
  24-column grid on `.tools-slot` in six rows from the supplied reference:
  Image | Logo; Gradient with Strength over Height beside it; Font alone;
  Text | Align | Place; Show | Eyebrow; Bubbles across the width. The width
  is what buys it: the centre column had 322px of slack because the card is
  capped by height, not width, so widening the toolbar costs the canvas
  nothing. Twenty-four columns is not arbitrary — it is the smallest count
  that fits the reference's proportions against what the controls actually
  render at (upload slot 211, logo chips 109, gradient colour row 144, font
  select 144, Text 41, Align 98, Place 160, Show 136, Eyebrow 64); twelve
  leaves Logo 1.7px of slack. Each row's FIRST group declares
  `grid-column: 1 / span n`, and that is load-bearing: a span alone lets
  sparse placement fill forward along the current row, which put Text and
  Align in the empty half of the Font row. Do not shrink controls to save
  room: the suite pins segmented buttons at 32px tall and the gradient
  sliders at 150px wide, and pins the card at 504x630 at 1440x900 so the
  canvas cannot be spent on the toolbar.
- The workspace's own layout rules, replacing the one-row control bar's page
  height of 1244 and row heights of 71/61, which no longer exist: at 1440x900
  the card keeps its 4:5 aspect and the download row stays on screen, the rail
  and the toolbar scroll inside themselves, and below 1040px the three columns
  stack. That breakpoint is not cosmetic — without it the style bar overlaps
  the card at phone widths and a click on the card's top-left lands on a
  style button.
- The Social Card's default state is a regression invariant, at two levels.
  The canvas pixels hash `a14fcf56d18e9ea3`; that is the design itself and
  must not move. The exported file hashes `dadee5dc637029f2`. The older
  number `643e123d7a860c45` is the same pixels encoded at the old JPEG
  quality of 0.92, which is why `card-hash.js` still prints it: it is a
  pixel probe, not an export probe. Changes that are meant to preserve the
  existing design must leave all of these byte-identical.
- The Social Card exports at JPEG quality 1, and that is not a round-number
  flourish. Chrome's canvas encoder subsamples colour 4:2:0 at every quality
  below 1 and writes 4:4:4 only at 1, so colour detail is capped however high
  the quality goes: chroma error measured against the canvas is 35.6 dB at
  0.92 and still 36.3 dB at 0.99, then 54.6 dB at 1. Lowering it to save
  bytes reintroduces the softness it was raised to remove.
- Bubble rings are a white disc drawn UNDER the photo, with the photo clipped
  to the aperture — never a stroke over a photo clipped to the outer radius.
  Stroking composites the boundary pixel twice and leaves a grey halo around
  the circle, measured at 61–76 levels below the background on a dark photo.
  The photo is also drawn in one pass from the decoded original: a step-down
  pre-pass sounds like a sharpening measure and is the opposite, costing
  contrast below Nyquist (0.93 → 0.89 at a 6.5px period).
- The Quote card is a second LAYOUT in the one engine, not a second engine.
  `cardStyle` selects a layout and a set of editable blocks; every layout
  returns a `blocks` array and `render()`, the overlay, the bubble keep-out
  and the contrast note iterate that rather than naming eyebrow, headline and
  dek. A third style is a third layout and nothing else. The default headline
  card's hashes above are what says the refactor kept its pixels.
- The Quote card's geometry is measured off the supplied reference, which is
  1200x1500 and therefore in canvas pixels: quote baselines 1064 / 1129 /
  1194 / 1259 — a pitch of exactly 65, so 65px at leading 1.00 — source 1318,
  caption 1367, lockup 1417, i.e. the headline card's own lockup. Gaps are
  59 quote-to-source, 49 source-to-caption and 50 from the lowest visible
  block to the lockup's top; a hidden block hands its place to the one above
  it, as the dek does. The measure is 1040, NOT the headline's 1000: the
  reference's widest line inks 1024px with no quote mark on it, and greedy
  wrapping reproduces its four lines for any measure in [1038.1, 1069).
  All three blocks are Black — measured, not eyeballed: at tracking 0.04
  Black puts `FIRST LAST` at 200.8px against the reference's 202 and the
  caption line at 464.7 against 463, where Bold cannot reach either (197.5
  and 456.8 at best).
- Quote auto-sizing is the headline's rule with the headline's numbers: the
  largest size from 90 down to 65 that reaches AT MOST THREE lines and keeps
  the block below the card's vertical centre. The three-line gate is load
  bearing. With no line gate the sweep stops at 89, where the reference copy
  runs to six lines; at four lines it stops at 68. At three, copy that cannot
  reach three lines anywhere in the range — the reference's own included —
  falls through to the floor and is set at 65 in four lines, which IS the
  reference card. 65 is a HARD floor: copy that will not fit on the card even
  there warns and is not shrunk further. The source (38) and the caption (30)
  never move with it.
- Opening quotation marks hang, and the amount is measured IN PLACE:
  `leadHang()` takes the line's width less the line without its first
  character, so the kerning and letter-spacing between the mark and the letter
  after it are in the number. Measuring the glyph alone would be 38.35px at
  the quote card's 65px where the real advance before an `A` is 34.45.
  `drawLine()` is the one place a line's x is decided and so the one place the
  hang is applied: left-aligned the whole advance comes off, which puts the
  first LETTER on the box edge and the mark in the margin; centred HALF of it
  does, because there the block's edge is the centre axis and half is what
  puts the body's optical centre on the card's. Same rule, two references.
  Wrapping is not touched — the mark still counts toward the measure, so no
  line re-breaks and the quote card still reproduces the reference's four
  lines. `textBoxes()` applies the same shift so the bubble keep-out follows
  the type.
- The overlay mirrors the hang with `text-indent`, and the single value works
  for both alignments because of how Chromium treats it: measured, a negative
  indent moves a CENTRED first line by half its value and a left-aligned one
  by the whole of it — exactly the ratio between the two canvas shifts. No
  character is added or removed, so the caret offsets are untouched.
- Only OPENING marks hang, and that is a caret decision rather than a
  typographic one. CSS can shift the overlay's first line and not its last, so
  a closing mark's correction — about 19px on a centred quote, half a
  character on screen — would leave the caret and the selection off the glyphs
  on every multi-line quote's last line. The export and the preview are the
  same canvas either way; it is the editing that would suffer. Do not add it
  without solving that.
- A featured quote is set in quotation marks, so a committed quote without
  them is enclosed in them — at the two points the punctuation tidy-up runs,
  on blur and before an export, never while typing, because adding characters
  mid-edit would break the one-to-one map between the overlay's offsets and
  the canvas's glyphs. The words are untouched; deleting the marks is an
  ordinary edit.
- A quote card has Place, like the headline card, and the quote stack is
  always BUILT bottom-anchored against the lockup and then moved as one by it
  — Top puts the ink top on the safe margin, Centre halves that, and the
  lockup never travels with it. Building it downward for Top instead would
  put the gaps in a different order, so the card would not be the same
  composition moved but a different one. The gradient follows Place as it
  always has, and the sizing sweep reads `placeLimit()` rather than the
  vertical centre, so Top and Centre get the whole card above the safe
  margin. Place therefore lives in the SHARED panel: both working styles have
  it. A quote card still has no Font control — Source Sans 3 is the only
  family a quote is set in — and no eyebrow, dek or eyebrow colour. It DOES
  get the background image, because the reference is type over a photograph.
  Bubbles stay headline-only.
- The toolbar is still two panels — the shared controls (image, logo,
  gradient and its colour, type colour, alignment) and the selected style's
  own — but they are no longer two boxes. Shared is where it is so that every
  style reaches the engine's single set of element ids; a second Logo or
  Gradient control would be a second binding to keep in step. The reference's
  rows interleave the two (Font between the sliders and the Text row, Place
  beside Text and Align), so `.card-tools .tool-panel.layout-panel:not([hidden])`
  is `display: contents` and the groups are items of the slot's one grid,
  placed by their `ctl-` class. The `:not([hidden])` is deliberate, not tidy:
  `.tool-panel[hidden]` is the weaker selector, so without it a hidden style's
  panel would reappear. The stub panel is excluded and keeps its dashed box.
  Every group is now in source order the way the grid lays it out, so tabbing
  follows the eye: Font moved into the shared panel when the text card gained
  a font choice, which is what removed the one group that was out of
  sequence. Keep it that way when adding a row -- the supporting image is
  the one exception, and it says why where it is declared. The suite counts
  the groups in panels that are not hidden, which is fifteen on a headline
  card; Text style is a sixteenth and belongs to the text panel, so it is
  not among them.
- A style button never converts the selected card. A quote card and a
  headline card do not hold the same copy, so converting in place would
  either throw work away or leave fields the new layout cannot show. With a
  committed card selected it begins a new provisional card — including when
  the style is the one that card already is, because the button means "start
  a card of this style". This replaces Phase 1's "change the selected card's
  style".
- The Text card is the third layout, and its geometry is measured off the
  supplied reference — a 679x179 composite, about 130px per card for 1200, so
  the margins are good to +/-9 while the type sizes are confirmed by pitch,
  which averages the error out. Headline pitch 111 against the panel's
  100/114 and body pitch 65 against its `TEXT COPY 65/100`; background
  #FFF6EA flat on the reference, though the card is no longer set on it --
  see the background note below; ink rgb(54,59,67), which is the Charcoal
  already here; the
  lockup at 1422-1449, i.e. the card's own position, and dark, so a text card
  defaults to the black one; left margin ~92, so the card's existing 1000px
  box. The headline's ink top is 231 on ALL THREE of the reference's text
  cards, the short one included — which leaves its white space at the bottom
  — so the block is TOP-ANCHORED, which is still the DEFAULT and is still
  what every card made before Place arrived comes back on; see the Place
  note below, which moves it down and nothing else. The 231 is what the mock
  measured and is NOT what ships: `TEXT_TOP` is `SAFE_TOP`, the same inset a
  headline card placed Top uses (measured, its ink top is exactly 100), which
  was asked for so the templates agree — and it makes the margins symmetrical
  for nothing, because the type then runs from 100 at the top to the same 100
  above the lockup. Headline last baseline to body first is 120, and
  paragraphs are 92 apart against 65 within one, i.e. PARA_EXTRA 27. Worth knowing: the mock's own type measures about 4.5%
  tighter than a true 100pt, so it fits one more word per line than this does.
  The panel's sizes are the specification and are what ships.
- Text-card fitting is NOT the quote card's. Both blocks start at the panel's
  sizes; the BODY steps down first, 65 to 52, because the brief asks the
  headline to stay dominant; then the headline, 100 to its existing 85; and
  then the card warns rather than shrinking further. Copy that will not fit
  even at the floor is answered in TWO layouts rather than thirty — measured,
  the full walk cost 15.3ms a render against a ~37ms keystroke budget, and
  that case is exactly someone mid-sentence in a long piece.
- EVERY block is rich, and the shape of it is: the browser owns the markup
  and the canvas reads it. `blockParas()` walks an overlay into paragraphs of
  text plus ONE STYLE FLAG PER CHARACTER — flags rather than a run list,
  because that keeps `wrap()`, `breakOps()`, `sliceLines()` and the hang
  working on indices exactly as they did, with a styled measure summing the
  runs inside a slice. `styleWithCSS` is forced off so Chrome writes `<b>`
  rather than a styled span, and the italic is a REAL face: the self-hosted
  Source Sans 3 carries weight but not slope, so
  `SourceSans3-Italic-Variable-latin.woff2` is committed beside the roman
  (the same v20 latin subset, under the OFL already there). A measure proves
  it rather than the eye: a drawn italic has different advances from the
  roman, a synthetic oblique has identical ones.
- `emFlags()` returning NULL when nothing is emphasised is not an
  optimisation; it is what keeps every card that came before where it was.
  With no flags the measuring and the drawing take the single-font path they
  always took, down to the `textAlign` the canvas is set to, which is what
  leaves `a14fcf56d18e9ea3` / `dadee5dc637029f2` byte-identical.
- Emphasis is offered only where there is a FACE behind it. `FACES` records
  what the repository actually holds — Source Sans 3 as a variable roman and
  a variable italic, 200–900 each; Libre Bodoni as a roman, 400–700 — and
  `boldWeight()` is `min(familyMax, max(weight, 700))`, never lighter than
  the block's own. So bold on a Black headline would be 700 against its 900
  and is refused, Libre Bodoni has no italic file and is refused, and in both
  cases the button is disabled and its title says which. Nothing is
  synthesised: the engine never asks the canvas for a slant it has no file
  for. With no block being edited both buttons are off rather than aimed at
  a block the writer did not choose.
- One pair of buttons serves every style, which is why Emphasis is in the
  SHARED panel with no `data-styles`. `emphasisTarget()` is the block being
  edited — the browser's selection belongs to exactly one — and the buttons
  fire on `mousedown` with `preventDefault`, or the selection would be gone
  before the command ran. The group sits in the half of the Font row that
  was already empty, so the thirteenth control costs the toolbar no height;
  on a quote card Font is hidden and it starts the next row, on a text card
  it shares the one row with Logo and Align.
- Markup is the card's content, so `getState()` carries `innerHTML` for
  every block and `setState()` sanitises what comes back. The two places
  text is rewritten in place had to stop assigning `textContent` for the
  same reason: `syncEditableBreaks()` writes the swapped whitespace into the
  text nodes WHERE THE CHARACTERS LIVE (falling back to the old rewrite only
  for a structure it did not expect), and the quote's marks are written into
  the first and last text nodes. Either one assigning over the block would
  flatten the emphasis out of it on the next rewrap.
- The sanitiser keeps emphasis anywhere and paragraphs only in the block
  that declares `data-paras` — the body. A `div` or `br` unwrapped from a
  single-line block leaves a SPACE behind: two pasted lines should be two
  words, and the length matters as much as the sense, because
  `syncEditableBreaks()` refuses to rewrap a block whose text is not the
  same length as the canvas's lines. Enter is gated on the same attribute.
  A paste keeps its paragraphs in the body and collapses to one line
  everywhere else.
- The placeholder reads `.is-blank`, set from the block's text, because
  `:empty` cannot see a block as blank once it may hold markup: Chrome
  leaves a `<br>` behind when the last character goes.
- The body is also the one block the overlay WRAPS FOR ITSELF, and the two
  facts are connected. Its paragraphs are `<div>`s whose CSS margin carries
  PARA_EXTRA, so the overlay has to lay the block out itself; for that to
  land the caret on the glyphs, the canvas's breaks must be the ones CSS
  makes. So the body's tracking is 0 and its `wordSpace` is null, which
  `wordAdvance()` reads as the face's own advance — letter-spacing and
  word-spacing both resolve to 0 and the two engines measure the same string
  the same way — and the editorial break pass runs on the headline ONLY.
  `syncEditableBreaks()` is skipped for it (`wrapsItself`), so no newline is
  ever written into a block whose newlines mean a paragraph. Verified by
  hit-test: `caretRangeFromPoint` over a glyph on the first, fourth and last
  lines lands within a character of it.
- Because the overlay wraps the body itself, the canvas has to reproduce the
  line boxes CSS makes — and TWO KINDS OF BREAK are not the same thing. A
  top-level block element is a PARAGRAPH: its own line, plus PARA_EXTRA above
  it. A `\n` inside one is a HARD LINE BREAK: its own line, no gap. The `\n`
  is a real CHARACTER, which is what Chrome writes for Shift+Enter under
  `white-space: pre-wrap` and what every offset in this engine counts —
  `locate()`, `caretOffset()`, `proofReplace()` and the per-character
  emphasis flags all work on characters, and a `<br>` element contributes
  none. `paragraphsOf()` reads that shape; `inlineParas()` keeps the old
  behaviour for every other block, where a newline IS a space.
  `layoutText()` splits each paragraph on its breaks and wraps the pieces
  separately, because `wrap()` would treat a `\n` as an ordinary break
  opportunity and `sliceLines()` would drop it.
- `normaliseParas()` is what makes that shape reliable, and it is load-bearing
  rather than tidy. Chrome leaves the FIRST paragraph as bare text at the
  root, and the CSS gap is `div + div`, so the browser gave the second
  paragraph no gap while the canvas gave it 27px and everything below drifted.
  It therefore wraps every top-level inline run in a `<div>`, lifts nested
  blocks to the top level (CSS gives a nested div its own line box), and
  turns any `<br>` that is not an empty paragraph's filler into a `\n`. The
  filler stays, because it is what keeps an empty paragraph a line tall.
  Three divergences were measured against the overlay before this existed: a
  hard break cost the canvas a whole line (it was read as a space),
  `<div><br></div>` cost it an extra one (the break inside it and the one
  after it were both counted), and a bare first paragraph cost 27px. Each
  moved the caret off the glyphs for everything below it.
- The ENTER KEY IS THIS EDITOR'S, not the browser's, and the mapping is the
  one that was asked for: one press is a SOFT LINE BREAK (the next line, at
  the ordinary pitch), a second press PROMOTES that break to a paragraph —
  the break is deleted and the paragraph split, so no blank line is left
  between them — and Shift+Enter is always a soft break. Enter where there is
  nothing to break, at the start of a paragraph or in an empty one, does
  nothing, which is what keeps empty lines off the card however hard the key
  is hit. `charBefore()` is the whole state machine: `''` at a paragraph
  start, `'\n'` after a soft break, the character otherwise.
- A soft break is written by `insertBreak()`, NOT by
  `execCommand('insertLineBreak')`, which writes TWO newlines at a
  paragraph's end and leaves the caret between them. It does need the second
  one there, and that is measured rather than copied: under `pre-wrap` a
  break at the very end of a block renders no line at all — `"a\n"` is one
  65px line box, `"a\n\n"` is two — so without it the caret would sit at the
  end of the line the writer just left. The extra goes in behind the caret,
  and `layoutText()` drops the same trailing break CSS drops, so it is
  invisible in both engines. Do not "tidy" either half away on its own.
- A deliberate blank line is worth ONE EMPTY LINE AND NO GAP. The key can no
  longer make one — two presses are a paragraph — so this now governs markup
  that arrives some other way, a paste or a loaded card. The canvas
  suppresses PARA_EXTRA for an empty paragraph and
  `.edit-rich > div:has(> br:only-child)` suppresses the margin for the same
  one; those two rules have to move together or the caret drifts from the
  blank line onward.
- A paste keeps the structure it carries: a blank line is a paragraph, a
  single newline a soft break. It is inserted through the same two
  primitives the Enter key uses — `insertBreak()` and `splitParagraph()` —
  rather than through `insertText` with newlines in it, which Chrome turns
  into paragraphs of its own.
- The lockup has a protected zone and nothing is ever drawn into it.
  `logoGuard()` — `logoRect().y0 - TEXT_LOGO_CLEAR` — is the single line that
  the text card's fitting sweep, the clip in the renderer and the warning all
  read; written out separately they would disagree, and the card would warn
  about copy it still drew. The layout marks the first line whose ink bottom
  crosses it as `clip` and reports `hidden: { block, lines }`; `drawLines()`
  stops there, so the preview and the export are the same canvas. Under every
  style there is a second floor in `drawLines()` at `logoRect().y0` itself,
  which cannot reach a composed card: the headline's dek sits 85.5px above
  the lockup's top and the quote card's caption 50px above it, both clear of
  their own descenders. Nothing is truncated or rewritten — the overlay keeps
  every character, and the download asks before writing a file that is
  missing some.
- The floor is HARD, which is a stronger rule than the clip and sits in front
  of it: an edit that would cross it is REFUSED. `textGood` holds the last
  text card that fitted, markup and caret together, and the input path puts
  it back when the layout that follows overflows — so typing, a break or a
  paste that will not fit changes nothing at all, not one pixel. The type is
  never shrunk past its approved minimum to make room: the sweep still runs
  first (body 65→52, then the headline 100→85) and the refusal is what
  happens at the floor of it. Deleting can only make a block shorter, so it
  always passes and the writer can always edit their way back out. A paste
  is refused whole rather than part-inserted, because truncating someone's
  copy silently is the thing this is here to prevent.
  `textRefused` keeps the warning up through the repaint that restores the
  card, or the refusal would clear its own message.
- The warning is the one the brief specifies and nothing more: red, a `⚠`
  span and the words **Shorten text.**, in `#sizeNote`, which is a paragraph
  of the PAGE and not of the card, so it cannot reach the JPG. The detail —
  which sizes were tried — lives in the `title`, because by the time it
  shows, the edit has already been refused and the only useful instruction
  is the one in the message. It clears itself on the first edit that fits.
  A card LOADED with more copy than fits is not an edit and is not refused;
  there the clip and this warning are what keep it off the lockup.
- There is ONE background, `CARD_BG` — the pale blue the headline and quote
  cards show with no photo on them. The text card was built on the
  reference's cream and was moved onto this by request, so that a carousel of
  mixed cards reads as one set; the cream is recorded above as what the
  reference measured, not as what ships. One constant, used by the text
  card's fill and the no-photo fill alike: a second would be a second thing
  to keep in step, and the later background-colour phase extends here.
- An empty block reserves its PLACEHOLDER'S OWN number of lines, not one.
  `placeholderLines()` wraps `data-placeholder` in the block's style, and at
  display size "Click to add a headline" is two lines in a 1000px box —
  reserving one line put the body's placeholder on top of the headline's
  second line on an empty text card. The reserved lines are blank, so the
  canvas still draws nothing; only the geometry is kept, which is what the
  writer clicks.
- Both of the text card's blocks are optional, `shown.textHead` and
  `shown.body`, with a Show group of its own in the same shape as the quote
  card's. A block switched off takes no room at all, while an empty one that
  is still on reserves its placeholder — the two are not the same state. The
  stack is top-anchored, so whichever block comes first starts on the card's
  top margin: drop the headline and the body begins where the headline would
  have, by ink top rather than by baseline (each face sits on its own ascent
  above the same margin).
- The text card's display headline is set in either committed family, and the
  SIZE and LEADING are the panel's 100/114 whichever one it is: choosing a
  font changes the face and nothing else about the composition. `TEXT_HEADS`
  holds the two, each with its own tracking, and the floor stays 85. One
  select serves both cards that have a choice — `fontSelect` drives `headKey`
  on a headline card and `textHeadKey` on a text card, and each card keeps
  its own — because a second select would be a second binding to keep in
  step. The untouched template copy names the face it is set in and is
  swapped on a font change while `textPristine` holds, the same rule the
  headline card's copy follows.
- A text card shows only the shared controls that belong to it. Each shared
  group may name the styles it appears on with `data-styles`; no attribute
  means all of them. A text card therefore has Logo, Font, Align — Align IS
  the centred/left layout selector — the shared Emphasis buttons, the
  supporting image, the Background colour swatches, and its own Show, Text
  style and PLACE — its own, not the shared one; see the note below — and no
  BACKGROUND photo (`ctl-image`,
  which is the full-bleed one), scrim, strength, height or text colour. The
  hidden groups need
  `.card-tools .control-group[hidden] { display: none; }`: `.control-group`
  sets `display: flex`, and an author rule outranks the UA's `[hidden]`,
  which is why `.tool-panel[hidden]` carries the same line.
- THE TEXT CARD HAS A VERTICAL **PLACE** — Top, Center, Bottom — and the
  block is BUILT at the head and then moved down as one, which is
  `layoutQuote()`'s own shape with the sign reversed. The slack is what the
  copy itself leaves between its ink bottom and `logoGuard()`, and the move
  is `max(0, slack) * k` for k of 0, 0.5 and 1. Measured on the template
  copy: the slack is 188, so Centre spends 94 and Bottom lands the last ink
  on 1317, which IS `logoGuard()` — never past it, by arithmetic rather than
  by a clamp.
  TOP IS THE DEFAULT AND SPENDS NOTHING, which is what leaves the reference
  composition and the recorded export `2eff58d4ca55a314` byte-identical.
  THE SHIFT IS THE LAST THING `layoutText()` DOES, after every fit test, and
  that ordering is load-bearing: `clip`, `hidden` and `over` are what
  `textSweep()` judges a candidate on, so the sweep cannot move and no size
  this card has ever chosen can change. The slack is clamped at zero, so a
  card whose copy OVERFLOWS shifts by nothing and its clip, its warning and
  its hard refusal behave exactly as they always did — measured, a card
  loaded past the limit at Bottom still inks at 100 and still says
  `Shorten text.`
  FOUR COLLECTIONS MOVE AND NOTHING ELSE HAS TO: `headBaselines`,
  `bodyBaselines`, the band rects and `listRows`. Everything downstream
  derives from those — `placeEditable()` takes the overlay's top from
  `baselines[0]`, `textBoxes()` feeds the proofreader and `judgeInk()`,
  `frameOf()` reads the bands, `drawListMarks()` reads the rows — so the
  caret, the marks, the contrast sample and a picture in flow all follow for
  free. `setFlowGap()` writes a RELATIVE margin and needed nothing.
  `rawTop` STAYS THE ANCHOR and `top` / `bottomInk` are post-shift, which is
  the quote card's own distinction and is what anything asking where the
  stack STARTS reads.
- IT IS ITS OWN FIELD, `textPlace`, AND NOT `align.v`, and that is the
  decision the whole thing rests on. `align.v` carries
  `original | top | center` and describes a BOTTOM-anchored composition
  where `original` IS the foot and the other two are moves UP. A text card
  is anchored at the HEAD, so the same three words would mean the opposite
  things, there would be no value left meaning the foot, and a real
  `'bottom'` would make this file's own recorded warning — that `align.v`
  *"says the foot as 'original', never as 'bottom'"* — actively misleading.
  AND `align.v` FEEDS FOUR SHARED READERS: `placeLimit()`, `gradSide()`,
  `logoDrawTop()` and both other layouts' own shifts. `logoDrawTop()` puts a
  brand's artwork at the OPPOSITE END from the type, so a text card writing
  `center` there would flip Jenna & Sheinelle's lockup to the foot on a card
  whose copy is still composed against it. Keeping the two apart means NOT
  ONE of those expressions changes, every recorded hash and all six default
  exports hold, and `tests/card-text.js` asserts that a text card's
  `align.v` never leaves `'original'` at any placement.
  NO MIGRATION, for the same reason: a record saved before this carries no
  `textPlace` and falls back to `'top'`, which is where it already drew.
  Nothing a writer approved moves under them — the lockup's pin's own rule.
  It is the `listStyle` pattern exactly: a module-level `let`, a line in
  `getState()`, a validated read in `setState()`, and an entry in the
  workspace adapter's `signature()` so that moving the block COMMITS a
  provisional card, which is the fault the Social Comment and `cbColour`
  each walked into in turn.
- THE CONTROL IS THE TEXT CARD'S OWN and sits in the TEXT panel, not beside
  the shared `ctl-place`. Those three buttons read Bottom / Top / Center
  against a bottom anchor, so on a card whose type is at the head they would
  light "Bottom" — a control lying about the card. The word is **Place**,
  the same one the other two cards use, so a writer moving between styles
  has not learned a second name.
  `wireSegmented()` TAKES A GETTER AND A SETTER now rather than reading
  `align[axis]`, so all three groups share ONE click handler and a fourth
  would need no new shape; and it marks through `syncAlignButtons()` rather
  than its own group, which is what keeps the two Place groups from drifting
  against each other and leaves one place a button is ever marked from
  state. `releasePicks()` still fires, because moving the block is a
  composition change and the type picks its own contrast now.
  IT COSTS THE TOOLBAR NOTHING, measured rather than assumed: `ctl-list` is
  `1 / span 12`, so twelve columns were already free on that row, and the
  group renders at **168px** against the slot's 360px track and shares it —
  `sameRow` true, Place starting at x1183 where Text style ends at 1181.
  The suite's sixteen-group count is taken on a HEADLINE card and is
  untouched by a text-only group.
  `slotBoundaries()` NEEDED ONE CORRECTION and it is the subtle one. It
  deliberately probes `textSweep([])` — the layout with the bands OUT — so
  the insertion points cannot move as the frame does, and that probe has
  MORE slack than the card the writer is looking at, so it centres lower.
  The whole computation is done in the probe's own unshifted coordinates,
  which is what the `TEXT_TOP` fallbacks in it were always in, and the LIVE
  layout's shift is added at the end. Hit-tested, not reasoned about: the
  boundaries move by exactly the shift and a drop lands where the pointer
  is.
- THREE PICTURES, THREE NAMES, used in the toolbar and everywhere here: the
  BACKGROUND IMAGE fills the card and sits behind everything (`#uploadRow`,
  `ctl-image`, the label written in `buildUploadSlot()`); the INSET IMAGE is
  a photograph placed within it (`#imageGroup`, `ctl-support`); and the
  SOCIAL COMMENT is a screenshot of an audience reaction (`#socialGroup`,
  `ctl-social`). The circular BUBBLE is the fourth and oldest.
  They were both called "Image" until the names were asked for, which is
  why the internal identifiers still read `cardImage` / `imageFrame()`: a
  mechanical rename across `app.js` would have buried the change that
  mattered. The names the TEAM sees are the two above, and the suite checks
  both labels.
- ONE RECORD TYPE, TWO SLOTS: `insets.photo` and `insets.social`, either or
  both null, and a card may carry one of each. They differ in ONE place --
  where the aspect comes from. A photograph's `ar` is the shape the writer
  picked; a screenshot's is the FILE's, `naturalWidth / naturalHeight`, and
  that single line is the whole of "do not force social screenshots into
  photographic proportions". Everything else is shared, because none of it
  ever cared which picture it was placing: the anchor, the guard rails,
  `placeFrame()`, `findSpot()`, `fitInset()`, the drag, the corner handles,
  the flow band and the export. `frameSize(el, w)` derives the height from
  the width and that picture's own `ar`, so a short comment takes a compact
  frame and a long one a tall frame with no preset in the way.
  The pictures keep off EACH OTHER as well as off the type, the lockup and
  the bubbles -- `imageKeepOut(self)` excludes only itself -- and the order
  a conflict is settled in is written down rather than left to chance:
  `rescueBubbles()` runs before `rescueImage()`, and inside the latter the
  photograph is rescued before the screenshot.
- A SOCIAL COMMENT'S FLOOR IS LEGIBILITY, not composition: `SOCIAL_MIN_W` is
  **600**, where a 1080px phone capture draws at 0.556, so body text taken
  at 3x (42px) lands at 23px on the exported card. At a photograph's 220 the
  same text would be 8.5px. The fitting search stops at 600 and the card
  warns instead of shrinking a comment out of readability, and the slider
  and a corner drag stop there too. The ONE thing that overrides it is the
  card's own height: a 900x2400 screenshot is 1380 tall at 517 wide, and
  517 is what it gets, because otherwise it could not be shown whole at all.
  `Reset` puts the frame back to the measure's width, the file's aspect and
  zoom 1 -- the undo for a zoom, which is the only thing that can crop a
  screenshot.
- `setAdjust()` TESTED ONLY BUBBLES. `adjusting = on && selected >= 0 &&
  bubbles[selected]`, so the inset image's double-click set it and it
  immediately read false: the second editing mode was reachable there by
  holding Shift and no other way, which is why nobody found it. It now takes
  either selection, and each picture's group carries an **Adjust** toggle
  that says which mode is live. The canvas already said it -- a solid
  outline for the frame, dashes and a grab cursor for the picture inside.
- Each group's OPTIONS are on screen only while that picture is SELECTED,
  which the brief asks for and which is also what keeps the toolbar from
  growing: Add/Replace and Remove are always there, the shapes, the width,
  the zoom and Adjust are not. Fifteen groups now, 579px tall, so 1366x768
  and 1280x800 scroll the column where only the first did before.
- The INSET IMAGE is TWO MODELS in one record, and which one is live is
  the card's own: on a headline or quote card it FLOATS -- clicked, dragged
  and resized on the canvas, held off the type and the lockup by the bubble's
  guard rails -- and on a text card it is a BLOCK IN THE COPY, dropped on a
  paragraph boundary with the copy reflowing below it. `y` and `placed` are
  the writer's intent while it floats; in flow they are OUTPUTS of the
  layout and `at` is the state. `x` is an output under BOTH models -- see
  the anchor below. `imageInFlow()` is the one predicate that says which,
  and it is `isText()` and a photograph, nothing more.
  It shipped first as a BAND -- docked to an edge, with the copy reflowing
  around it -- then as a float on every style, and the text card's half of
  that was reversed by request. Measured, the float was never usable there
  anyway: see the table below.
  A HEADLINE card's layout still reads nothing about the image, which is
  what keeps `a14fcf56d18e9ea3` / `dadee5dc637029f2` byte-identical; only
  `layoutText` takes a band, and only when a text card holds a photograph.
- The supporting image's control is SHARED and names no `data-styles`,
  because the picture belongs to the card rather than to one of its styles
  and all three working styles take one. It shipped inside the headline
  panel, where `assets/carousel.js` hides the whole panel for any other
  style -- so the engine supported a quote and a text card's photograph
  while nothing on screen could add one. The suite missed it because every
  image check drove `setSupportImage()` directly; there is now one that
  goes through the file input itself, on each style in turn.
  It is also the ONE group whose source position is not its grid position:
  `order: 14` lays it out last, below the headline panel's three, so on a
  headline card the tab order reaches it before them. That is the price of
  appending a row to the reference's six rather than renumbering them.
- THE INSET IMAGE IS ANCHORED TO THE TYPE, and `x` is therefore DERIVED on
  every style rather than stored: `insetAnchorX(w)` is
  `alignLeft() ? insetBox().left : CENTRE_X - w / 2`, and it is the only
  place a frame's x comes from. That is the whole of "the alignment is
  automatic" -- with no second place for x to live there is nothing to fall
  out of step, so a resize, a change of Align and a reload all land on the
  same number and nobody has to re-centre a photograph by hand. The text
  card's band had this from the start; the float was free until it was
  asked for, and consolidating the two was most of the work.
  `insetBox()` is the CARD'S OWN MEASURE, read off the style that card sets
  its copy in -- 1000 inset 100 on a headline and a text card, the quote
  card's own 1040 inset 80 -- and it gives the maximum width too, replacing
  the float's old `W - 2 x edge` of 1080. That is what makes the rules
  shared rather than copied: one accessor, no per-template numbers.
  The consequences, all deliberate: a drag moves the frame UP AND DOWN only
  (`placeFrame` takes its x from the anchor, so `dx` moves nothing),
  `escapeFrame()` offers two candidates where it offered four, and
  `findSpot()` scans a column rather than a grid.
- The frame can no longer slide sideways past a short line, and that COSTS
  ROOM, which was measured before it was chosen. Legal positions at the
  anchor, 10px grid, default copy, identical for centred and left:

  | card | Bottom | Top | Centre |
  |---|---|---|---|
  | Headline, horizontal 840 | 18 | 17 | **0** |
  | Headline, square 600 | 21 | 20 | **0** |
  | Headline, vertical 540 | 9 | 8 | **0** |
  | Quote, horizontal 840 | 30 | 25 | **0** |
  | Quote, square 600 | 33 | 28 | **0** |
  | Quote, vertical 540 | 21 | 16 | **0** |

  Top and Bottom are the two cases the brief names and they cost nothing.
  CENTRE loses: the bands above and below centred copy are shorter than any
  standard size. So a picture FITS ITSELF ON ARRIVAL -- `fitInset()` tries
  the standard size and then 6% smaller at a time down to the shared floor,
  and the first with somewhere legal wins: 538x403 on a centred headline
  card, 384x384, 281x374, and 588x441 / 456x456 / 346x461 on a quote card.
  It runs on an arrival and on a shape change and NEVER AGAIN: a size the
  writer chose is not altered behind their back, so a later move with no
  room holds the picture and warns, as it always did.
- THE TYPE MOVES AND THE PICTURE ANSWERS, and that is a RESCUE rather than a
  rule of its own: `rescueImage(l)` sits beside `rescueBubbles(l)` in
  `render()`, under the same `rescuing` guard, and it was the whole of the
  "images overlap headlines" fault -- the frame's keep-out was snapshotted at
  pointerdown and never consulted again, so changing Place slid the headline
  under a frame that stayed where it was. A frame the moved type STILL CLEARS
  is left exactly where the writer put it: a deliberate position is not
  overridden for tidiness. One the copy has grown into is pushed the shortest
  distance by `placeFrame()`, then looked for in the room above or below the
  type by `findSpot()`, and HELD when there is neither. Every one of those is
  a function that already placed a frame on upload; what was missing was
  calling them again.
  It takes the ANCHOR first, before it judges legality, and that is what
  re-places the picture the moment Align changes -- in the same render,
  with its size, crop, zoom and height untouched.
- Three aspects and nothing else -- `horizontal` 4:3, `square` 1:1,
  `vertical` 3:4 -- starting at 70%, 50% and 45% of the canvas width. They
  are RATIOS, not sizes: a frame is resized from its corners and keeps its
  shape, capped at the card's width while it floats and at the 1000px MEASURE
  in flow, where it is a block of the copy and sits in the copy's own column.
  The CIRCLE belongs to the bubble, which is still there; this feature does
  not draw one.
- Switching shape keeps the frame's AREA, not its width, and that is measured
  rather than tidy: keeping the width turns an 840 landscape into an 840
  square, half as big again, which usually has nowhere to go and dropped the
  image. Keeping the area carries the same visual weight across the three,
  and the search steps the size down 6% at a time if the first try will not
  fit.
- Nearly all of the interaction is the bubble's, reused rather than rebuilt:
  `#bubbleLayer`'s SVG overlay now carries an `.image-hit` rect and four
  corner handles beside the bubbles' circles, so `select()`, the outside
  click that finishes editing, `keepOut()` SNAPSHOTTED AT POINTERDOWN (text
  cannot reflow mid-drag and a boundary that jitters is unusable), `panBy()`,
  the `guideGroup` that draws every keep-out while a drag is live, and the
  `is-blocked` styling all came free. Shift, or the adjust mode a
  double-click turns on, pans the photograph inside the frame -- the bubble's
  own rule.
  The hit node is in the OVERLAY, which is why the image can never be stuck
  behind the type: hit-testing belongs to the overlay, not to the order
  things were painted in. `.bubble-layer` is `pointer-events: none`, so the
  rect and the handles must re-enable it and must stand down while the colour
  dropper is armed -- the same trap the bubbles document.
- A BUBBLE AND THE INSET IMAGE KEEP OFF EACH OTHER, which until it was
  asked for they did not: `imageLegal()` knew the type and the lockup but
  not the bubbles, and `bubbleLegal()` did not know the frame, so either
  could be dropped on the other. Both directions now use the same
  `circleClearsRect()` with `BUBBLE_CLEAR`, the circle against the frame --
  not the bubble's bounding box, which would refuse a ring sitting in a
  corner of the clearance for nothing. `imageBlocker()` hands over the
  bubble's box all the same, because an escape is a push off a RECT and a
  conservative push is the right kind of wrong.
  WHO GIVES WAY is the render's order, not an accident: `rescueBubbles(l)`
  runs before `rescueImage(l)`, so a bubble moves out of the picture's way
  and the picture yields only when the bubble cannot. Neither can chase the
  other, because a rescue only ever moves something that is ILLEGAL and the
  move that fixes it fixes the pair.
- `rectsClear()` is the only new geometry: the rect counterpart of
  `circleClearsRect()`. `escapeFrame()` and `placeFrame()` are the rect forms
  of `escapeRect()` and `placeBubble()`, so a blocked drag is pushed to the
  nearest legal spot by the shortest distance rather than refused. The insets
  are the BUBBLE's own `BUBBLE_EDGE` 60 and `BUBBLE_CLEAR` 40, because
  "behaves like the bubble" should mean the same numbers.
- A FLOATING photograph with NOWHERE LEGAL TO GO is HELD, not placed badly
  and not shrunk: nothing is drawn, `#sizeNote` says there is no room for
  the inset image and to shorten the copy, and `tryPlace()` on every render
  puts it down by itself the moment the copy leaves space -- at the size it
  has, never a smaller one, because the fit happens on arrival only. That
  case is real and measured. Counting legal positions on a 10px grid at
  those insets, BEFORE the frame was anchored to the type -- the anchored
  counts are in the table above, and this one is kept because it is what
  says the text card had to reflow:

  | card | horizontal 840x630 | square 600x600 | vertical 540x720 |
  |---|---|---|---|
  | Headline | 450 | 1029 | 495 |
  | Quote | 750 | 1617 | 1155 |
  | Text, template copy | **0** | **0** | **0** |
  | Text, two short paragraphs | 300 | 735 | 165 |

  A Text card carrying its template copy has NO legal position for any shape,
  at any inset down to 30/16: its copy runs from the top margin to y1130 and
  the lockup guard starts at 1317. That is a property of the copy and not of
  the card -- shorten it and 300 to 735 places appear. Do not answer it by
  shrinking the frame (the only gap on a full Text card is about 250x190,
  which reads as broken) or by moving the type. That row of zeros is WHY the
  text card reflows instead: a picture on the card that is all copy has to
  make its own room, and the four boundaries below are where it makes it.
- IN FLOW there is one band PER PICTURE, each on its own boundary, and two
  on the same boundary stack with one gap between them in `INSET_KINDS`
  order -- the photograph above the screenshot -- so the result is never
  ambiguous. `layoutText` takes the LIST of pictures rather than a flag, a
  boundary's band costs `gap * (n + 1) + the heights`, and `setFlowGap()`
  writes one stylesheet rule per band. The sweep tries BOTH pictures, then
  the one with the smaller band alone -- the likelier of the two, and one
  extra sweep rather than two -- and then neither, holding what did not fit.
  The copy wins, as it always has.
- IN FLOW the boundaries are `0 ... n` for n paragraphs: 0 above the body --
  under the headline when there is one -- k before paragraph k, and n below
  the last. The four positions the brief names are that whole range, so
  nothing else is enumerated anywhere. The frame takes `insetAnchorX()` like
  every other style, so the picture needs no alignment control of its own,
  and `imageFrame()` returns the drawn rect under either model, which is
  what lets the overlay, the draw and the suite read one thing.
- ONE derived number for the air around a picture in flow: `imgGap` is one
  body line's own PITCH, which is the blank line a writer would type to
  separate a photograph from the copy -- and because it comes off the body
  size it shrinks WITH the type when the fitting sweep steps down. That is
  the brief's "spacing recalculated proportionally" without compressing
  anything, which this repository never does. The band is
  `gap + frame + gap` and it REPLACES the gap at the boundary it is dropped
  on -- `PARA_EXTRA` inside the copy, `GAP_HEAD_BODY` above the body, and
  nothing at all below the last paragraph, where nothing follows it. So the
  boundaries cost DIFFERENT amounts, and the difference is measured at the
  body's floor of 52: over the plain layout the band costs the frame's own
  height plus **47** above the body, plus **52** below the last paragraph and
  plus **72** between two. That 25px spread is exactly why a move can be
  refused where an insertion was not, and `tests/card-image.js` finds the
  window by stepping the frame 10px at a time rather than hard-coding it.
- The overlay's gap is ONE STYLESHEET RULE, rewritten in place by
  `setFlowGap()`, and it must not be an inline style on the paragraph `<div>`:
  `sanitiseRich()` strips every attribute from a kept element, so the margin
  would be wiped by the next keystroke and the gap would flicker out from
  under the caret. Only a boundary INSIDE the copy needs it -- slot 0 is free
  because the overlay's `top` is derived from the first baseline the canvas
  has already moved, and the last slot is free because nothing follows it.
  The value is exactly the extra baseline-to-baseline advance the canvas
  took, so the browser's line boxes stay the ones the canvas drew; the suite
  hit-tests the first character of the paragraph below the band and it lands
  within one character of itself.
- THE COPY WINS, which is the same rule the bubbles follow. A text card that
  holds a photograph is swept with the band in the stack; if no pass fits,
  the copy is laid out exactly as it would be with no photograph at all and
  the picture is HELD -- never clipped, never drawn over the lockup, and the
  type never shrunk past its approved minimum to make room for one. Nothing
  new does that work: `chooseTextLayout()` already walked body 65 to 52 and
  then the headline 100 to 85, and `logoGuard()` is the limit every pass
  tests, so the logo's protected zone is structural rather than a check that
  could be forgotten.
  A LAYOUT THAT DROPS A LINE HAS NOT FITTED, whether or not a picture is in
  the flow. `over` and `hidden` are not the same question -- `hidden`
  measures every line against `Hg`, which has a descender, where `over`
  measures the last line's own ink, which often has none -- so a line can be
  clipped while the ink still clears the guard.
  THAT TEST WAS GATED ON A PICTURE and should not have been, which is
  recorded here as the fault it was rather than quietly corrected. The
  acceptance test read `!over && !(withImage.length && hidden)`, so with no
  picture in the flow the sweep ACCEPTED a layout that threw a line away.
  Found on the Jenna & Sheinelle text card, whose face sets the shared
  template copy one line longer than Source Sans 3 does: the body clipped a
  line at **65px, the TOP of its own ladder**, and the sweep stopped there
  rather than taking the step it already had. The card then warned about
  copy it could have set simply by stepping down -- measured, one point was
  enough, and it now sets at 64 with nothing hidden.
  IT ALSO LEFT THE HARD FLOOR HALF-APPLIED. This file already records that
  an edit crossing the floor is REFUSED; that was true of an INK overflow
  and quietly false of a line-box one, so a writer typing past the floor got
  clipped copy instead of a refusal. Both halves are the same one-line fix.
  WHAT IT CHANGED, stated because it is a real behaviour change: copy that
  clipped at the top of the ladder now steps down and fits, and copy that
  fits at NO size is now refused at the keyboard where it was previously
  drawn clipped. A card LOADED past the limit is still not an edit, is still
  not refused, and still warns -- `syncSizeNote()` has always fired on
  `l.hidden`. Nothing reachable by a default card changed: thirteen of the
  toolbox's fourteen default exports are byte-identical across this and the
  band work, the fourteenth being the Jenna text card that was broken.
  `tests/card-text.js` pins it by SEARCH rather than on one hand-picked
  string -- over a range of copy lengths, a clipped line may only ever
  appear once the body is at its floor of 52 -- with a second assertion that
  the walk is really taken, so the first cannot pass vacuously.
- The refusal is the brief's, word for word, in `#sizeNote`: **The content is
  too long to accommodate an image. Please shorten the text before adding an
  image.** It is a paragraph of the PAGE and not of the card, so it can never
  reach the JPG. An upload with no room is held and inserted by itself the
  moment the copy leaves space; a MOVE with no room gives the picture its
  previous boundary back rather than leaving it held, because a placement
  that worked is not destroyed by one that did not, and `imgRefused` keeps
  the message up through the repaint that restores it -- the same shape as
  `textRefused`.
- SHRINKING is always allowed in flow, whether or not the result fits yet:
  that is how a writer answers "no room", and a smaller band can only free
  space. Growing has to earn it, and a shape change searches the same 6%
  step-down the float does with the LAYOUT as its judge. A held FLOATING
  frame may be shrunk for the same reason, and a shape change on one now
  searches downward from the shape's own size rather than parking at it,
  which is what makes "choose a smaller shape" a real answer rather than
  advice that lands it back where it was.
- `signature()` in the workspace adapter had to learn the image: it
  enumerates fields rather than flattening them, so adding, moving,
  resizing or reshaping a picture did not commit a provisional card.
- "Above AND below the copy" is a CENTRED composition's freedom. A default
  headline card is bottom-anchored with the lockup under it, so there is
  genuinely nothing below its copy; the suite sets Place to Centre for that
  check and puts it back afterwards.
- Meme carries no supporting image, and now it is because its PANELS are
  its pictures rather than because it had no layout: `carousel.js` has it
  `ready: true` and `setState` accepts all four styles. LISTICLE was beside
  it and is GONE rather than finished -- a list is four formats of the Text
  card's body, so there was nothing left for the button to start that the
  Text card does not already start. `tests/card-delete.js` and
  `tests/cooking-club.js` both name the styles.
- The image group costs the toolbar ONE window size, 1366x768, and the
  simpler controls did not give it back: the group is a single collapsed row
  (43px) until a photograph is in it, and the column had twelve pixels of
  slack there before it existed. Every other size shows all fourteen groups
  at once; that one scrolls inside itself, which the layout rules already
  allow, and `tests/card-invariants.js` states exactly that.
- The template a new card starts from lives in the engine — `blankDoc(style)`,
  built from a snapshot of the start-up document — not in the workspace. The
  workspace used to enumerate the fields it copied, which is exactly the list
  that goes stale when a field is added to `getState()`.
- The Text card's LIST is four formats of the one body block, never four
  templates: `listStyle` is `plain | bullet | number | check`, a paragraph
  is an item, and `plain` is exactly what the body has always been.
  THE CONTROL IS LABELLED **Text style** on screen and `listStyle`,
  `listSelect`, `ctl-list`, `LIST_STYLES` and `listOn()` everywhere else.
  That is the repository's keep-the-old-name rule rather than a mismatch to
  tidy -- the same reason `social-card/` is called TODAY and `cooking-club`
  names every Food export -- and it is recorded here so the next reader does
  not "fix" one half of it. `tests/card-list.js` pins the label a writer
  reads; the identifiers are pinned by every other line that uses them. That
  last part is load-bearing in the same way `emFlags()` returning null is —
  with no list every expression evaluates to the one it replaced, which is
  what leaves every card made before this one where it was. Switching
  formats touches the marker and the indent and nothing else, so the words
  and their order cannot be lost in the swap.
- The list's geometry is measured off the supplied bullet reference, which
  is 1200x1500 and therefore in canvas pixels: the disc inks x 111–120, so
  10px, with its centre 13px above a baseline at 499; the item text pens at
  ~150 and a wrapped line pens there too. WHERE THE BLOCK SITS is measured
  rather than assumed: the longest line inks to 1062, which greedy wrapping
  puts in a measure of 910–955, i.e. a right edge on 1100 — the card's own
  margin. So the list sits in the existing 1000px box and the marker column
  is a gutter INSIDE it, not a hang into the margin. (The mock's headline
  inks at 82, left of its own list; that is the design series' margin, the
  same one whose 231 ink top the card already overrides with `TEXT_TOP`,
  and it is not followed. The mock's body is 45px and the card's approved
  65 with its floor of 52 is what ships, which was asked for.) Divided by
  the mock's 45 those are the em factors in the file: `LIST_GUTTER` 1.111,
  `MARK_INSET` 0.244, `BULLET_D` 0.222, `MARK_RISE` 0.289 — em, because the
  fitting sweep moves the body and a 50px gutter stranded under 52px type
  is the compression this repository never does.
- ONE derived number for the marker column, the way `recipe.js` derives its
  quantity column from the widest quantity on the card:
  `max(LIST_GUTTER, MARK_INSET + widest + MARK_GAP)` in ems. A disc needs
  0.966 and takes the gutter, which is what reproduces the reference; `10.`
  needs more and gets it, and that is the whole of "consistent alignment
  between numbers and text" — no second rule, and every marker left-aligned
  at the same inset whatever it is.
- The indent reaches the rest of the engine through `boxLeft(st)`, which
  gained an `st.boxLeft` override beside the `st.boxW` one it already had.
  The body is laid out in `{...BODY, boxW: BOX_W - indent, boxLeft:
  BOX_LEFT + indent}`, so `wrap()`, `drawLine()`, `placeholderLines()`,
  `textBoxes()` and the overlay's own `left`/`width` all follow with no
  argument threaded through any of them. The derived object is memoised by
  indent: `variants()` keys its cache on the style object, so a fresh one
  each render would re-measure the emphasis faces every frame. Verified by
  hit-test, as the body's wrapping always is: the caret lands within a
  character of itself at all four styles.
- Markers are DRAWN PATHS, never glyphs or emoji — the Food card's star
  rule, for its reason: a font renders differently wherever the tool is
  opened. A number is the one marker that is type, and it is the body's own
  face at its own weight so it cannot read louder than the line. An EMPTY
  item takes no marker and is not counted, so a blank line shows no stray
  dot and the numbering does not spend one on it.
- A checkbox's state is `data-checked="1"` ON THE PARAGRAPH, which is the
  one place it survives being reordered, cut and pasted, or carried through
  `getState()` — the markup is already the card's content. `sanitiseRich()`
  strips every attribute from a kept element, which is why the flow gap is
  a stylesheet rule; it now has ONE exception, that attribute on a direct
  child of the block that declares `data-paras`, and the attribute is LEFT
  in place rather than removed and written back, because `dirty` means "the
  DOM under the caret was rewritten" and a checkbox list would report it on
  every keystroke.
- The checkbox's hit target is a rect in `#bubbleLayer` beside the bubbles'
  circles and the frames' rects — hit-testing belongs to the overlay, and
  it stands down while the dropper is armed, the trap both of those
  document. It cannot steal a click from the copy, because the marker
  column is outside the editable's own box: the overlay now starts at the
  text. In the exported JPG the box is a graphic and nothing more, which is
  what the brief asks for in those words.
- In a list ENTER STARTS AN ITEM (`splitParagraph()`) and Shift+Enter
  breaks the line inside one — the mapping every list editor uses, chosen
  over the body's own two-press rule, which still governs plain copy. The
  guard in front of both is unchanged, so Enter at an item's start or in an
  empty one does nothing and the key cannot make an empty bullet however
  hard it is hit. Alt+Up/Down moves the item the caret is in; the ITEM
  moves, so the caret's own container and offset still mean what they meant
  and the selection is simply put back. Numbering follows by construction —
  a number is drawn from position, never stored.
- Choosing a list puts the card on LEFT, in the Align control rather than
  behind it. A marker hangs off a fixed left edge, so a centred list is not
  a thing the card offers; the writer sees which alignment they are on and
  can put it back.
- WIDOWS in a list are deliberately not chased. The body is the one block
  the overlay wraps for itself, so its breaks must be the greedy ones CSS
  makes; `polishLines()` runs on the headline only and must go on doing so.
  That is the answer to "prevent awkward widows where possible": not here,
  not without moving the caret off the glyphs.

- The MEME card is the fourth LAYOUT in the one engine, and like the Quote
  and Text cards it is a layout and a set of blocks, never a second editor.
  Every number is measured off the six supplied references, which are
  1200x1500 and so already in canvas pixels.
  PANELS ARE EXACT EQUAL DIVISIONS of the full canvas -- no gutters, no outer
  margin, no borders -- found by scanning rows 5/1495 and columns 5/1195 of
  each reference for a change of colour: `MEME 2 BOX V` seams at x=600,
  `MEME 2 BOX H` and `MEME caption 2` at y=750, `MEME caption 3` at y=500 and
  1000, `MEME 4 BOX` at both. So `MEME_LAYOUTS` is a column count and a row
  count per arrangement and the rects come out of division; there is not one
  literal panel coordinate in `app.js`. The two blues in the mocks are
  placeholders, as the brief says: (201,237,251) is `CARD_BG` itself and
  (44,197,241) is the `#2cc4f1` already in `EYEBROW_INKS`.
- THERE ARE TWO CAPTION TREATMENTS and both ship, because the brief and the
  artwork disagree and only this satisfies both. The brief asks for a caption
  per panel in every arrangement; four of the six references instead show ONE
  caption centred on the card, straddling the seams. `MEME caption 2` and
  `MEME 2 BOX H` are the SAME two stacked panels with one treatment each,
  which is what says the treatment is orthogonal to the arrangement rather
  than part of it. So every card has four panel captions AND the card's own
  centred one, each able to be off, and the centre caption is simply the one
  whose rect is the whole card -- every rule below is one rule applied to a
  rect. A blank card opens with a caption per panel on a STACKED arrangement
  and with the centre caption otherwise, which is what each reference shows
  (`MEME 2 BOX H` is the one that disagrees with its own geometry, and it is
  one click away). Side by side the panels are 600 wide, so a caption of any
  length wraps in them; that is the same answer from the other direction.
  THEY ARE ALTERNATIVES, never both at once, which `memeExclude()` enforces
  in `setMemeCap()` and again in `setState()`. With both on they overlap --
  a four-panel card lays the centred caption straight across Caption 1 and
  Caption 2 -- and every reference uses one or the other. Switching one on
  switches the other side off, which is ONE CLICK either way rather than
  four to clear first, and nothing is discarded: `shown` has never touched a
  block's markup, so the words of whichever side went dark are still there
  when it comes back. `memeCapDefault()` already produced one side or the
  other per arrangement, which is the confirmation that this is the rule the
  card was built around.
- THE WHITE STRIP is the FACE's own ink band and never the line's. Measured
  on `MEME`, whose centre caption runs to two lines: the ink is 693..741 and
  755..803, a pitch of 62 at leading 1.00, under white that runs 688..819
  unbroken. Equal strips at that pitch are 70 tall and OVERLAP BY 8 -- which
  is what makes both lines carry the same 5px above the ink and 16 below.
  That asymmetry is the Food card's `faceBand()` finding exactly, and
  `faceBand()` is ported here for it. Box height is `band + 2 x PAD_Y`; box
  width is the line's ADVANCE plus `2 x PAD_X`, padding on the advance and
  never on the ink, because an `a` and an `M` have different side bearings.
  `MEME_PAD_X` is 0.22em (13.5/62 on the centre caption, 9.25/42 on the panel
  caption, which agree to 1%) and `MEME_PAD_Y` is 0.08em (5/62).
  BECAUSE THE STRIPS OVERLAP, every strip is drawn before any type is:
  `drawMemeStrips(l)` is one pass and `drawLines()` the next. Interleaved,
  the second strip would paint over the first line's descenders.
- The caption sizes that SHIP are 65 and 45, where the mock inks at 62 and
  42. The mock's own type measures about 4.5% tighter than the real face --
  already recorded for the Text card -- and 65/45 are sizes the toolbox
  already sets. The VERTICAL arithmetic confirms it without that correction:
  at `MEME_PAD_Y` 0.08 over a 0.95em band a box is 1.11em tall, and the panel
  caption's measured 50px box solves to exactly 45. The ink is the Charcoal
  already here and is deliberately NOT the card's own `ink`: a caption is
  charcoal on its strip whatever else the card is set in, so the Text colour
  control stays off a meme card. The box is white, or the yellow the
  published Andy Cohen conversation card uses to tell its two speakers apart,
  measured off that card at (242,206,50).
- A panel caption's box bottom sits 20px above its panel's own bottom edge
  (measured 479 against a 500 seam, 1479 against the card's 1500), and its
  measure is the panel inset by a TWELFTH of its width each side -- which is
  the card's own 100px margin on a full-width panel and the same proportion
  on a 600px one, so no per-arrangement number is written down. Top, Centre
  and Bottom are the WHOLE of where a caption can go: TEXT DOES NOT MOVE
  UNDER THE POINTER on this card, by request, so dragging is the
  photographs' gesture alone. It shipped with a free offset a drag wrote,
  clamped to the panel's band; that offset is gone, so a caption cannot
  leave its panel by construction rather than by a clamp.
- THE LOCKUP MOVES, and it has to. Four references put it bottom-centre in
  white, where the headline card already draws it (measured ink 474..721 x
  1419..1450 against `logoRect()`'s 247x34 box at y0 1417 -- the card's own
  lockup, unmoved); the two with a caption per panel, and the published Andy
  Cohen card, put it TOP-LEFT, because the bottom panel's caption is already
  sitting where it would go. So `memeLogoSide()` DERIVES it -- bottom unless
  a visible caption's strip would collide -- and NOTHING can override that:
  the Auto / Bottom / Top left control it shipped with is gone, because
  "always on the bottom unless" is only true without one. It is a collision
  test against the lockup's own rect rather than a test of the PLACEMENT,
  which is stricter in the one way that matters: a caption set to Bottom in
  the FIRST panel of three is nowhere near the mark and the lockup correctly
  stays put. Top-left is (43, 39), measured off `MEME caption 3`, whose own
  bottom-centre lockup sits 2.5px left of the card's centre, so it carries
  about two pixels of slop.
  THE CORNER IT MOVES TO IS NOT AUTOMATICALLY FREE, which is why `logoHit`
  and its warning survive the control: measured, the top-left lockup runs
  x 43..290 and y 39..73, the template's own caption placed Top inks from
  x 290 and just clears it, and a longer one inks from 123 and does not.
  Advisory, never a refusal, and the lockup is painted last so it is never
  the thing that disappears.
- Three overrides on shared code, each INVISIBLE to every style that came
  before, which is what leaves `a14fcf56d18e9ea3` / `dadee5dc637029f2` and the
  six default exports byte-identical:
  `centreX(st)` beside the existing `boxLeft(st)`, read by `drawLine()` in
  place of the bare `CENTRE_X` -- a panel caption centres on its PANEL, and
  for every style that existed `boxLeft + boxW / 2` IS `CENTRE_X`, so the
  default is the expression it replaced; the overlay already centred a block
  on its own box, so this makes the canvas agree with it rather than
  introducing an idea.
  `drawLines(..., floorY)`, because the floor that refuses to draw a line
  crossing `logoRect().y0` would clip a bottom-panel caption at 1430; a meme
  layout passes `H` and warns instead, and every other style passes none and
  gets the expression it always had.
  `l.logoX`, which `render()` uses in place of the centred expression,
  defaulting to the centred value.
- A PANEL IS FIXED -- it is the arrangement, not a frame the writer places --
  so there is no second editing mode here and no Adjust toggle. A drag inside
  a panel pans the photograph under the pointer, which is the Cover card's
  rule. `panelImageMetrics()`, `drawPanelImage()` and `panBy()` were already
  parameterised by a bbox and needed no change at all; the clip to the panel's
  rect is the ONE piece of new drawing. And because the pan is clamped to the
  overflow of THAT bbox, a photograph cannot leave its own panel by
  construction rather than by a check that could be forgotten. Crop is that
  pan plus the zoom, which is what the Cover card calls cropping too, and
  Reset is the undo for it.
- NOTHING OF THE OVERLAY SITS OVER A CAPTION'S WORDS, and that is the one
  rule the caption's editing rests on. It shipped the other way -- a hit rect
  across the whole block, both its drag handle and what a writer clicked to
  type, told apart by a threshold on the way up -- and measured, that rect
  was what the pointer found, never the editable. So there was no
  `cursor: text` (it computed to `move`), no hover ring, no
  double-click-to-select-a-word and no drag-select, and the caret was placed
  by hand through `caretRangeFromPoint` with the overlay standing down for
  one call. All of that is gone.
  It was replaced for a while by a GRIP in the panel's side margin, and then
  that went too when text was asked to stay put: there is no handle, and
  `syncMemeLayer()` draws nothing per caption at all. A PANEL's rect went
  the same way for the same reason: a panel covers its own caption, so a hit
  target there swallowed every click meant for the words. It is
  `pointer-events: none` chrome now, and the panel is selected and panned
  from the CANVAS, which sits BELOW the editable layer -- the editable gets
  its clicks first and what it does not want falls through to the panel,
  which is the right order. The cursor that says a photograph can be picked
  up moved to the canvas with it.
  `onMemePanelDown()` blurs a caption before it calls `preventDefault()`,
  because that call stops the browser moving focus and blur is where the
  punctuation tidy-up and the quote marks run.
- THE CARET IS THE CAPTION'S OWN INK, not the card's. `--card-ink` is the
  CARD's colour, which a meme card leaves at White, while a caption is drawn
  in `MEME_INK` charcoal on a white strip -- so the caret, the placeholder,
  the selection and the hover and focus rings were all white on white and
  the writer had nothing at all to show where they were typing. Measured:
  `caret-color` computed to `rgb(255,255,255)`. `syncInkVars()` overrides
  both variables on the five caption blocks, exactly as it already does on
  the eyebrow, and the `meme-cap` class carries dark rings and a dark
  selection in place of the white ones.
- A FILE DROPPED ON THE CARD IS HANDLED ON THE STAGE, never on the canvas,
  and that is a bug fix rather than tidying. The overlay's rects -- the meme
  panels, an inset image's frame, a bubble, a checkbox -- sit ABOVE the
  canvas and are NOT descendants of it, so a `dragover` over any of them
  never reached a listener bound to the canvas. Nothing called
  `preventDefault()`, so the browser handled the drop itself and NAVIGATED
  THE PAGE TO THE IMAGE, taking the workspace and every unsaved card with
  it -- the exact trap the Food engine already records. Measured before the
  move: `defaultPrevented === false` over a meme panel AND over a headline
  card's inset frame, so the meme card made a PRE-EXISTING fault total
  rather than inventing one. `#stage` contains the canvas, the editable
  layer and the overlay, so the event arrives whatever is drawn on top;
  `dragleave` needs a `relatedTarget` guard there, because it also fires
  when the pointer crosses between the stage's own children.
- A caption is the BODY's rich block, not the headline's: it carries
  `data-paras`, wraps itself, and its tracking is 0 with a null `wordSpace`
  so CSS and the canvas break the same string the same way. That is what
  keeps the caret on the glyphs and what lets a caption carry the writer's own
  line breaks. Its paragraph gap is 0, so a paragraph here is simply a line --
  `b.paraGap` defaults to `PARA_EXTRA`, which is what the body still gets.
  Emphasis is the shared pair with no change: italic works and bold is refused
  with the button saying why, because the caption is already Black 900 and
  `boldWeight()` never goes lighter than the block's own.
- FITTING IS AUTOMATIC ONLY, with no size control, the way the Recipe card
  has none. At the spec sizes nothing is swept, which is one layout per
  render; only the group that does not fit steps down (the centre caption
  65 to 50, the panel captions 45 to 34) and the two groups are independent
  because they are two different specs in the reference. WITHIN the panels it
  is one size for all of them, so a three-panel meme whose middle caption runs
  long still reads as a set. Past the floor the edit is REFUSED and the card
  says `Shorten caption.` -- `rememberText()` / `refuseEdit()` were
  generalised to `guardedBlocks()` for it, so the text card's behaviour is
  unchanged and the meme card got the mechanism for nothing.
- WIDOWS in a caption are deliberately not chased, and the reason is the
  list's: a caption is a block the overlay WRAPS FOR ITSELF, so its breaks
  have to be the greedy ones CSS makes. `polishLines()` runs on the headline
  only and must go on doing so. That is the answer to the brief's "avoid
  awkward widow words": not here, not without moving the caret off the
  glyphs. The writer's own break is the control, and it is preserved.
- A caption is proofread as DISPLAY copy, not prose: half the references are
  lower case on purpose, and all of them are fragments, so the sentence-level
  rules would nag at every one. `blockStyle()` reads the caption's style and
  size off the LAYOUT rather than from a table, because the panel decides its
  measure and the fitting sweep decides its size -- the marks have to be
  drawn against the block the card actually drew. `wireProofreading()`'s
  `headlineCard()` gained `&& !isMeme()`, or the hidden eyebrow, headline and
  dek would have been proofread on a meme card.
- AN ARRANGEMENT CHANGE DISCARDS NOTHING. `memePanels` is four slots and
  `memeCaps` five whatever the arrangement shows, so 4 -> 1 -> 4 brings the
  photographs and the captions back. That is a stated DEVIATION from the
  brief's "warn users if switching layouts will remove content, and allow
  users to confirm before destructive changes": the change is not destructive,
  so there is nothing to confirm. Reordering moves the PANEL -- its
  photograph and its caption together -- by swapping the records and the two
  editables' `innerHTML`, the one place either moves, which is what puts the
  new order into `getState()` and so into the thumbnail, the reload and the
  export. `swapMemePanels(i, j)` is that place and `moveMemePanel(i, dir)`
  is one line calling it, so the arrows and the drag cannot drift apart.
- ONE DRAG, TWO MEANINGS, and WHERE IT IS RELEASED decides which. Inside its
  own panel it pans the photograph, which is the crop; over a DIFFERENT
  panel the pan FREEZES and both panels say so -- the target outlined in
  `--select`, the source dimmed -- so the gesture has visibly become a move
  and dragging back into the original panel resumes the pan from where it
  stopped. Nothing is decided until the hand lets go, which is what makes a
  wandering pan recoverable without an undo. On release the two panels TRADE
  PLACES rather than the list shifting: with four panels at most, a swap is
  what a writer predicts and it is identical to the arrows between
  neighbours. An empty panel is a legal target.
- A meme card shows only the shared controls that belong to it: the
  White/Black lockup and the Emphasis pair. The background image, the scrim
  and its two sliders, Place, Font, Text colour and BOTH inset pictures are
  off -- `ctl-support` and `ctl-social` gained
  `data-styles="headline quote text"`, because a meme card's panels ARE its
  pictures. Bubbles were already headline-only.
  `tests/card-invariants.js` asserts fifteen groups on a HEADLINE card and
  that count is unchanged by construction; a meme card shows SIX --
  Layout, Photos, Captions and Caption, over the lockup and Emphasis.
- ALIGN IS GONE FROM THIS CARD and the centring is the style's own. Every
  reference centres its captions on their panel, and a strip is fitted to
  the line's own advance rather than stretched across the panel, so Left
  was a setting with one right answer -- a control that could only make the
  card wrong. `ctl-align` therefore took the same
  `data-styles="headline quote text"` the inset pictures carry, and the
  rule lives in `alignLeft()`, which gained `!isMeme() &&` -- the ONE
  predicate the canvas's `drawLines()`, `textBoxes()` and
  `memeStripRects()` and the overlay's `textAlign` all read, so the two
  engines cannot disagree and there is no second place to keep in step.
  Guarding the READER rather than writing `align.h` is what means a card
  arriving with `left` needs no migration; `align.h` stays in `getState()`
  because it is shared state and a meme card simply does not read it. For
  every other style the expression is the one it replaced, which is what
  leaves the recorded hashes byte-identical. The toolbar is no shorter for
  it: Logo (span 9) and Emphasis (span 7) already shared one row with
  Align's 8 making exactly 24.

## The Artkit template library

- THE INTERFACE AND THE GRAPHICS ARE TWO DESIGN SYSTEMS AND MUST STAY APART.
  `assets/artkit/shell.css` styles how people FIND tools; the brands inside
  the graphics -- `CARD_BG`, the Commercial Break presets, the Food corner,
  every recorded hash -- live in the engines. An interface colour must never
  reach an export, and `tests/artkit-ui.js` checks it in both directions: no
  page that draws a card loads `shell.css`, and no library page loads
  `toolbox.css`. The six default exports and `a14fcf56d18e9ea3`,
  `dadee5dc637029f2`, `3944407463`, `c2fa0c9799848332` / `275844263992ebdb`
  are byte-identical across the whole redesign, which is what says the rule
  held.
- EVERY NUMBER IS MEASURED off the three supplied 1672x941 references by
  scanning them for runs of colour. The shell is the same in all three:
  sidebar rule at **x=258**, content starting at **x=286** (a 28px gutter),
  content right edge **1648** (a 24px margin), header rule at **y=110**.
  Ground `#fefdfe`, every divider `#e6e8eb`.
  WHERE THE REFERENCES DISAGREE WITH THEMSELVES the refinement is taken, as
  the brief asks. Their grids drift -- columns of 656/684 on the two-column
  pages and 438/448/454 on the three-column one -- and EQUAL COLUMNS AT ONE
  24px GUTTER is what reproduces them: 3x438 + 2x24 is 1362 against a
  measured 1363, and 2x670 + 24 is 1364 against the same 1363. Their tints
  drift too (lavender reads `#ecd5fd`, `#eddafd` and `#ebd9fd` across the
  three), so ONE palette ships. The active navigation pill is the same peach
  as the TODAY.com card, one token, so the two cannot drift apart.
  THE SEVEN WERE THEN SOFTENED BY ONE SYSTEMATIC STEP, not by seven taste
  calls: each measured swatch taken into OKLab, its CHROMA scaled by **0.88**
  and its LIGHTNESS lifted **0.012**, hue held exactly, written back as hex.
  The family stays the family and the refinement is a RULE, which is the only
  way a palette survives being extended.

  | | measured | ships |
  |---|---|---|
  | peach | `#fedac9` | `#ffdfd0` |
  | yellow | `#feebb0` | `#ffefbc` |
  | mint | `#d9f8e2` | `#e0fbe7` |
  | lavender | `#ecd5fd` | `#eedafe` |
  | blue | `#c6f2fe` | `#cef5ff` |
  | coral | `#fed5d4` | `#ffdad9` |
  | cream | `#fef3da` | `#fff7e1` |

  CONTRAST IS MEASURED AFTER AND RISES on every one, because the step
  lightens: `--ui-ink` goes from 13.15-16.15 to **13.65-16.66** and
  `--ui-ink-dim`, which carries a Coming soon card's title, from 4.42-5.43 to
  **4.59-5.60**. All seven clear 4.5 for the dim ink and are far clear for
  the body ink.
  `--ui-select` IS THE PEACH and softens with it rather than being held back,
  which is what "one token" means. `search.css` declares its own copy of the
  seven, because a workspace loads that file and never `shell.css`, and the
  two must be the same seven.
  NO GRADIENT AND NO RESTING SHADOW anywhere in the library. The three
  box-shadows that exist are STATE or ELEVATION, not decoration -- the card's
  hover lift, the search field's focus ring and the search panel, which
  floats. Keeping the hover lift is a decision, recorded here so it is not
  later read as an oversight: a pointer affordance is not resting ornament.
- THE TYPE IS MATCHED ON CAP HEIGHT, NOT ON ADVANCE WIDTH, and that is the
  one place the references cannot be followed literally: they were drawn in
  a narrower face than Source Sans 3, so matching widths sets this type
  visibly too large. Measured on the homepage reference, "TODAY.com" inks 40
  tall (cap plus the y's descender, 0.87em) -> **46px**, and "Template
  library" inks 57 (ascender plus descender, 0.94em) -> **61px**.
  THE SCALE WAS THEN STEPPED DOWN ONE NOTCH BY REQUEST, because at the
  solved sizes the titles read as a consumer dashboard rather than an
  editorial platform. What ships is **52** for a page title, **42** for a
  two-column card and **32** for a three-column one, with the <=1380 step in
  proportion at 46 / 37 / 32 and the page title at 36 below 820. The solved
  numbers are kept above as what the references measure, not as what ships.
  ONE TRACKING AND ONE LEADING for every piece of display type here --
  `--ui-display-track` -0.02em and `--ui-display-lead` 1.08, declared once
  and read by the page title and both card titles, so a row cannot read as
  two hierarchies. The Coming soon label is NOT display type and keeps its
  own 1.2 and no tracking, deliberately.
  A LONGER TITLE WRAPS AND IS NEVER SET SMALLER PER CARD, and `text-wrap:
  balance` is what makes the break fall where the words do rather than
  filling the first line and stranding the rest.
  THE TITLE COLUMN HAS A MEASURED FLOOR AND THE ILLUSTRATION GIVES WAY,
  which is ONE RULE in place of a ladder of per-width numbers. The floor is
  the widest single word in the registry at that grid's size -- "TODAY.com",
  which sets **204.4px at 42**, 180.0 at 37 and 155.7 at 32 -- so
  `--ui-title-min` is 206 / 182 / 158 and `.ui-card`'s columns are
  `minmax(var(--ui-title-min), 1fr) minmax(0, var(--ui-art-w))`. The
  drawing's track shrinks first, so a name can always hold its longest word
  on one line.
  THAT WAS A REAL FAULT AND NOT A PRECAUTION. The column used to be whatever
  the drawing left over, and nothing measured it below 1672: at 1440 the
  three-column page set "Franchi/ses" and "TODAY Parent/s", and at 1280 even
  "TODA/Y" -- the exact fault this file already records at 1672, simply
  never looked for at the narrower widths. `tests/artkit-ui.js` now counts
  LINE BOXES against WORDS at every asserted width, which is the only check
  that can see it.
  `min-width: 0` on the title is the failure mode for a name longer than any
  in the registry today: a break inside the card rather than type running
  over the drawing.
- THE CARD'S TEXT COLUMN IS THREE ROWS -- title, a spacer that takes every
  pixel of slack, and the arrow (or the Coming soon label) -- inside a card
  that STRETCHES rather than centres. That is what makes "titles share a
  starting position" and "arrows are anchored however many lines the title
  runs to" true BY CONSTRUCTION: both are measured from the card's own
  padding box and the line count can only change what the spacer is worth.
  `.ui-card` set `align-items: center`, which centred the text column AS A
  BLOCK, and `.ui-card-text` had NO RULE AT ALL -- so there was nothing to
  align against. Measured before: the TODAY.com row's two titles started
  **25.9px** apart and their arrows ended 25.9 apart, the Social page had
  **three** different starts, and the home page 20.4. Measured after: every
  title on **30.0** and every mark **30.0** off the foot, on every page.
  `margin-top: 20px` on the mark is now a MINIMUM gap rather than the whole
  of the spacing, one number for the arrow and the label alike.
  THE CARD'S HEIGHT IS STRUCTURAL and `--ui-card-h` is GONE. A card is its
  illustration plus twice its padding, which falls out of the content once
  the drawing carries its own `aspect-ratio`, so it cannot drift from the
  artwork. The references measured 303-312 and one constant shipped, which
  left 24px of pure slack on a two-column card and **94** on a three-column
  one, where the drawing is only 150 tall -- the "excessive empty space" the
  refinement brief names. At 1672 that is 280 and 210.
  THE CARD FILLS ITS CELL, and this is what the `min-height` was hiding: the
  `<li>` is the grid item and the `<a>` is inside it, so the grid's own
  stretch reaches the li and stops. One `display: grid` on the li passes it
  on. Without it a two-line title made its card 32px taller than its
  neighbour's at 1152.
  THE RADIUS IS **16px**, down from 22 by request.
  PADDING STAYS TWO NUMBERS, 40 on a two-column card and 28 on a
  three-column one, and the arithmetic is why: at 28 the three-column text
  column is 186 against a floor of 158, where the two-column card's 40 would
  leave 162 and four pixels of headroom. The GAP was unified at 16 and cost
  nothing.
- `assets/artkit/registry.js` IS THE ONE SOURCE OF TRUTH. Sections and
  templates, each with a name, a section, a destination, an illustration, a
  tint, a status, search keywords and an order. The sidebar, every library
  page's cards, the breadcrumbs and the search all read it and nothing else,
  so ADDING A TEMPLATE IS ONE RECORD and no page is edited at all.
  HREFS ARE ROOT-RELATIVE AND NEVER ABSOLUTE, because GitHub Pages serves
  this repository under a project subpath -- a leading slash resolves to the
  user site's root and 404s. Each page declares its own prefix (`data-root`)
  and `ArtkitRegistry.url()` joins the two, so one place does that
  arithmetic; `tests/artkit-ui.js` fetches every destination from every depth
  rather than trusting it.
  FOLDER NAMES ARE NOT DISPLAY NAMES, which is this repository's standing
  rule: `editorial-templates/` is TODAY.com on screen and
  `social-templates/social-card/` is TODAY. Nothing moved on disk, so no
  saved link broke.
- `assets/artkit/shell.js` BUILDS THE SHELL FROM THE REGISTRY, and a library
  page is three facts: its root prefix, its section and its title. THIS
  REVERSES A RULE RECORDED ABOVE -- that a landing page's markup is written
  into it so that it needs no JavaScript -- and the reversal is deliberate:
  the brief asks for a registry that generates the cards, the navigation and
  the search, and for adding a template not to mean editing several unrelated
  pages. Search needs script in any case. The rule still holds for the nine
  workspaces, whose bar is markup.
  A PAGE MAY CARRY ITS OWN CONTENT instead of a grid by marking it
  `data-ui-content`; the shell moves it into the main column. That is what
  lets one shell serve Help without forking it or inventing a card for
  something that is not a tool.
- `assets/artkit/search.js` AND `search.css` ARE THEIR OWN FILES, because
  BOTH the library shell and every workspace's bar carry the field and the
  two must run one implementation rather than two that drift. A workspace
  loads the registry and these two and NOTHING else of the library's -- never
  `shell.css`, which would build a sidebar over an editing page. The field
  self-mounts into an empty `<div id="appSearch">`, so a workspace needed no
  init code and no engine was touched.
  IT MATCHES NAMES, SECTIONS AND KEYWORDS, which is what makes the brief's
  own two examples work: "recipe" reaches TODAY Food and "Commercial Break"
  reaches Franchises, neither word appearing in a template's name. Every
  result names the section it lives in, which is what tells the Social
  shelf's TODAY from the TODAY.com section.
- A TEMPLATE THAT IS ANNOUNCED BUT NOT BUILT CARRIES NO HREF AT ALL -- in the
  registry, so the card, the sidebar item and the search result are all
  `<span>`s together. With nothing to link to there is nothing to click,
  nothing for Tab to reach, nothing to open in a new tab and nothing to drag
  to the address bar, with no JavaScript and no empty page invented to link
  to. That is the mechanism the old tiles followed and it survives unchanged;
  the card keeps its tint and its illustration, loses the arrow, says
  `Coming soon` under the title and cancels its hover lift, because a card
  that rises under the pointer is promising something it cannot do.
- THE CARD ILLUSTRATIONS ARE SUPPLIED ARTWORK, in
  `assets/artkit/illustrations/`, one flat SVG per template on a shared
  **240x200** stage, and every box the interface draws one in is that 6:5 so
  nothing is ever stretched -- by `aspect-ratio` now rather than by a width
  and a height written side by side, so the two can never disagree. The box
  is `minmax(0, var(--ui-art-w))`: up to **264** on a two-column card, **180**
  on a three-column one and 228 below 1380, and NARROWER when the title
  column's floor needs the room.
  THEY ARE THE THIRD SET AND THE FIRST THAT NEEDS NO EDITING, which is worth
  recording as the contract the next set is judged against. Read out of the
  archive before anything was copied: **zero** `transform` or `rotate`
  attributes, ONE outline colour `#363B43` at ONE width **4.5**, one paper
  fill `#FFF9EF`, and six accents -- `#F5C44D` `#49A978` `#F56A35` `#9870C5`
  `#ED796C` `#48B4D6`. The only stroke that is not the outline colour is the
  podcast icon's sound waves, purple because they are lines rather than
  fills. The set it replaced carried `rotate()` on **nine of fourteen**
  files, a heavier `#24232B` at width 5 with one stray at 4, and two one-off
  stroke colours -- the tilted compositions the refinement brief asks to
  remove.
  OPTICAL SIZE IS STANDARDISED AND THAT WAS MEASURED, not taken on trust:
  each drawing's ink box centres on **cx 120** within 1.5px and **cy 100**
  within 6, and occupies 44.0% to 56.3% of the stage -- `start-today` and
  `today-podcasts` the lightest, `social` the densest. Nothing was redrawn;
  these are supplied files and a finding about one would be reported rather
  than corrected.
  `tests/artkit-ui.js` READS THE FILES, not the page, for all of that: one
  240x200 stage, no transform of any kind, one stroke colour at one width,
  every fill in the palette (`none` is an instruction, not a colour), no
  script or external reference, and the count equal to the records naming
  one. That is what stops the NEXT drawing drifting from the set.
  AN ILLUSTRATION'S URL CARRIES `?v=`, through `ArtkitRegistry.artUrl()` --
  one place, read by the shell and the search alike. The drawings were the
  one set of local assets reaching the page without a version, which is
  exactly wrong for files REPLACED at the same path: a browser holding the
  old set would go on drawing it.
  The library shipped with two sets of drawings of mine -- fifteen card
  illustrations and six sidebar icons drawn inline in `shell.js` -- and both
  were taken out by request, with the SVG files deleted, while stronger
  designs were made. These are those designs, delivered and dropped into the
  space the first set was measured for, which is why no column, gutter or
  card height moved twice.
  THE SIDEBAR ICONS ARE STILL OUT, and that is still a DEVIATION FROM THE
  BRIEF, whose section 4 asks for navigation icons. Each section record keeps
  its `icon` field as the slot they come back to. Do not read the brief later
  and draw a set to fill it; the next set is being designed and this is where
  it goes. The compact 76px icon rail that existed only to show them is also
  still gone -- see the responsive note below, which says why the sidebar
  keeps its labels at every width instead.
  `art` IS OPTIONAL, and that is the mechanism rather than a tolerance:
  `cardFor()` and the search row both guard on the field, so a record without
  one renders NO IMAGE rather than a broken one. NO RECORD EXERCISES IT
  TODAY -- the third set is fifteen files against fifteen records and the
  **Challenge calendar** has `artkit-calendar.svg`, the gap the second set
  left -- and the guard STAYS for the next template announced before its
  artwork exists. The suite asserts by COUNTING rather than by naming a
  record, which is why closing that gap needed no edit to it.
  `tests/artkit-ui.js` ASSERTS THEY ARRIVE, which is the only thing that
  catches the fault that matters: a name mismatch between the registry and
  the folder renders as nothing at all and looks exactly like the interim
  state this replaced. So it watches the responses for anything but 200 or
  304, checks every `<img>` reports a `naturalWidth`, checks each is drawn at
  240:200 within 2%, checks the count of images equals the count of records
  with `art`, and checks no SVG has crept into a nav item.
  WHAT A FUTURE SET SHOULD KNOW, kept because it cost four attempts on one
  drawing of mine: at a 7px stroke on a 200x160 stage, AN OUTLINE MUST
  ENCLOSE AT LEAST ABOUT 25px EVERYWHERE. The sneaker's vamp was drawn
  running down to meet its sole and the sliver between them filled solid
  black on screen.
- THE WORKSPACE BAR MATCHES THE LIBRARY HEADER AND KEEPS ITS OWN DEPTH TO THE
  PIXEL. It was a floating white pill on the lavender ground; it is flat
  white with one rule under it now, so a writer moving between a library page
  and a workspace has not changed product. THE DEPTH IS WHAT MUST NOT MOVE:
  the editing canvas's budget is measured against this bar. It measures
  **70px** -- `.app-header-inner`'s 58 min-height plus the bar's own padding
  -- and the note above that says "every bar is 58px" is about that
  min-height, not about what the bar renders at. Adding the bottom rule took
  it to 71, so the foot padding is a pixel short to put it back on 70.
  Measured before and after: 70px, with the cards still 504x630 and 480x600
  at 1440x900 and every export byte-identical.
- RESPONSIVE MEANS DROPPING A COLUMN, NEVER SHRINKING THE INTERFACE. The
  three-column grid goes to two below **1600** and everything is one column
  below 820.
  THE 1600 IS MEASURED AND REPLACED 1180, which was the fault: a
  three-column card holds its full 180px drawing beside its 158px title
  floor at 410 wide, and 3x410 + 48 of gutters + 258 of sidebar + 28 + 24 of
  margins is 1588. Below that the drawing starts giving way, and a 138px
  drawing in a 360px card reads as an afterthought. At 1180 the grid stayed
  three columns down to widths where every name broke inside the word --
  measured at 1440 and 1280 before the fix.
  WHAT THE LADDER DRAWS, measured on the Social page: 1672 three columns,
  card 438x210, drawing 180; 1600 two columns, 633x280, 264; 1440 553x269,
  251; 1380 523x250, 228; 1280 473x223, 195; 1152 409x185, 131; 820 one
  column, 588x250, 228. Every title on whole words at every one. THE SIDEBAR KEEPS ITS LABELS AT EVERY WIDTH: it was a 76px rail of
  icons below 1180, and that rail existed ONLY to show an icon once the label
  was hidden, so it went with the icons and has not come back with the card
  illustrations, which are a different set in a different place. It holds
  258px down to 820 -- which leaves 842px of content at 1152 and two cards of
  409, each carrying a 228x190 drawing beside a title that still sets on
  whole words -- and narrows to 180 below that.
  What is asserted at 1680, 1600, 1560, 1440, 1380, 1280, 1152 and 820 is
  the brief's own list, the one the rail used to answer, and the one that
  was missing: no sideways scroll, no title over its card's edge, no clipped
  navigation, every destination still named, and NO NAME BROKEN INSIDE A
  WORD -- counted as line boxes against words, which is the only check that
  can see it.
  THE HEADER'S BRAND COLUMN STOPS MATCHING THE SIDEBAR AT 820, and that is a
  fix rather than an inconsistency: the lockup is one piece of artwork at
  7.25:1, so a column narrower than its drawn width CLIPS it -- half of
  "ARTKIT" was cut off at the old 76px rail, found on screen. Scaling it to
  fit instead puts it at 10px tall, which is not legible. So the column takes
  its own width there and `tests/artkit-ui.js` checks at every width that the
  mark's box sits wholly inside the header's and is drawn at the artwork's
  own proportions.
- THE PERMANENT RULES this library is built on:
  - Shared interface components have ONE source of truth: the registry for
    what exists, the shell for how it is framed, the search for finding it.
  - Navigation and template metadata live in the registry, never in a page.
  - Template library styling stays separate from exported graphic styling,
    and a test checks it in both directions.
  - Category cards follow one spacing, typography and illustration rule per
    grid, never per card.
  - A card's title starts and its arrow anchors on the card's own padding
    box, so neither moves with the number of title lines.
  - A card's height is derived from its illustration and its padding, never
    written down as a constant.
  - The title column has a floor measured from the registry's widest word
    and the illustration gives way, so names break on whole words at every
    width.
  - The tint family changes by one systematic transform, never swatch by
    swatch, and the contrast of both inks is measured after.
  - A supplied illustration keeps the contract -- one 240x200 stage,
    upright with no transform, `#363B43` at 4.5, fills from the recorded
    palette -- and a test reads the files to say so.
  - A new template integrates by adding a record, not by rebuilding
    navigation.
  - An interface change must not modify a rendering engine or saved project
    data, and must leave every recorded hash and export byte-identical.
  - Every established typography, editing and carousel invariant above this
    section still holds.

## Background colours, and type that picks its own contrast

- THE SIX APPROVED GROUNDS ARE SUPPLIED ARTWORK, in `assets/backgrounds/`,
  and the CARD DRAWS THE FILE ITSELF -- never a hex, never a CSS gradient,
  never a recreation. Each arrives at exactly **1200x1500**, which is the
  card's own size, so one `drawImage` at 1:1 reproduces the artwork and
  nothing is scaled or stretched. Measured against the source file at 1,558
  points per background, with no type and no scrim on the canvas: a worst
  difference of **ZERO** on all six.
  `build-swatches.py` writes only the 26px previews the control shows, and
  prints what each file measures. That split is the lockup's own rule for
  its measured reason -- pointing a 1200x1500 JPEG at a 26px box costs a
  decode and a scale per swatch, which is the 136ms mistake
  `assets/logo-black.build.py` exists for.
  THE NAMES ARE THE SUPPLIED ONES, mixed case included (`Blue.jpg`,
  `purple.jpg`), and `BACKGROUNDS` is the one place that case is written
  down.
- AUTOMATIC CONTRAST IS GATED ON A BACKGROUND THE WRITER CHOSE, and that gate
  is the whole reason `a14fcf56d18e9ea3`, `dadee5dc637029f2` and the six
  default exports are byte-identical across this work. Measured off the
  engine's own rows, the default Headline card draws white at **2.29:1** over
  its approved pale-blue ground and scrim and the default Quote card at
  **2.42:1** -- so judged literally, automatic contrast turns both charcoal,
  changes the approved reference design and moves every recorded hash. That
  white is DELIBERATE, and this file already records why: *the scrim exists
  for white, and the reference puts white over its thin upper part at
  1.6-1.8:1.*
  So `bgChosen()` -- one of the six, or an uploaded photograph -- is the gate,
  and on the bare default ground NOTHING IS JUDGED AT ALL. Same shape, and
  the same reason, as `photoBehindLogo()` and as `emFlags()` returning null:
  every recorded card is untouched BY CONSTRUCTION rather than by a threshold
  that happens to clear it.
  THE BRIEF ASKED NOT TO ASSUME EVERY SUPPLIED GROUND WANTS CHARCOAL, and the
  answer is measured rather than assumed -- it simply comes out the same six
  times. Whole-file means, white against charcoal: Red 1.31/8.59, yellow
  1.18/9.55, purple 1.53/7.35, Grey 1.48/7.63, Blue 1.68/6.69, Green
  1.76/6.42. Sampled in thirds they vary by at most 0.3, so there is no
  light-top, dark-foot case among them; that case belongs to photographs.
  Measured again per render, under the type the card actually drew, charcoal
  reads **6.33 (Green) to 9.72 (yellow)** -- every one far clear of the
  brief's 4.5:1.
- `ink` TAKES NULL FOR AUTOMATIC, exactly as `logoKey` and `eyebrowInk` do,
  and for their recorded reason: the colour is RESOLVED at paint time by
  `inkResolved()` and never copied into state, so an automatic card cannot
  fall out of step with its background and a writer's pick cannot be quietly
  overwritten. `blankDoc()` no longer writes `ink`, or every new card would
  be born pinned and the check could never fire -- the same correction
  `logoKey` needed.
- THE SAMPLE FOLLOWS THE TEXT, NOT THE PICTURE, and the proof is a photograph
  whose average would hide the answer. `judgeInk(l)` sits beside
  `judgeLogo(l)` at `syncInkNote(l)` -- after the photograph, the colour and
  the gradient are on the canvas and BEFORE the type is, which is the one
  moment the backdrop can be read, and the trap this file already records for
  the note itself. It reuses `inkContrast()`'s own machinery: the backdrop
  canvas at a fifth scale, `textBoxes(l)` per LINE, `relLum()` and
  `contrast()`.
  A candidate is scored by its WORST LINE and never by a mean. Measured on a
  split picture -- white above y760, near-black below -- whose own average is
  a mid grey that would answer every placement the same way: the card draws
  **white** with the copy at the foot and **charcoal** with it at the head.
  That is `tests/card-background.js`'s own worked example, and it is the one
  check that could not pass under a whole-card average.
- ONE DECISION FOR THE WHOLE GROUP, never per line and never per word, which
  `ink` being a single value already guarantees. Only the blocks this colour
  actually paints are sampled: a block carrying its own `inkHex` -- every meme
  caption and every Commercial Break block -- is excluded, and so is an
  eyebrow the writer set to Blue or Red, so an override can never drag the
  body's decision. A Blue eyebrow then survives an automatic charcoal body BY
  CONSTRUCTION, because `eyebrowResolved()` has always been
  `eyebrowInk || inkResolved()`.
  WHERE NEITHER COLOUR CLEARS THE BAR the stronger is still taken, no third
  colour is invented and the photograph is never altered -- and nothing claims
  the contrast is sufficient, because `inkRows()` keeps the real ratios and
  the note says what it always said.
- THE GRADIENT TURNS ITSELF OFF over a colour and the writer's settings are
  KEPT. `gradientOn()` gained `&& !bgOn()`, which is the whole of it:
  `syncGradientEnabled()` already reads that function and greys the checkbox
  and both sliders from it, and `drawGradient()` is simply never reached.
  `grad.strength` and `grad.height` stay in state, so a photograph coming
  back restores them -- measured across a colour -> photograph -> colour round
  trip, which also leaves the photograph's zoom and pan untouched to the
  digit.
- A COLOUR AND A PHOTOGRAPH ARE ALTERNATIVES AT PAINT TIME AND NEVER IN
  STATE. `bgOn()`'s branch comes before the photograph's in `render()`'s
  existing chain, and `photo` with its zoom and pan is left exactly as it is,
  so switching back and forth costs nothing and loses nothing -- which the
  brief asks for, and which falls out of this shape rather than needing a
  stash to restore from. Choosing a photograph clears `bgKey` for the same
  reason in the other direction: THE LAST CHOICE WINS.
  **None** is therefore a control and not a seventh ground: it is drawn as
  `CARD_BG`, which is literally what the canvas fills with no colour and no
  photograph, and it has to exist -- without it a colour would be a ONE-WAY
  DOOR on a card and the writer could never get their photograph back. That
  is the cost the lockup's pin accepts and a background cannot.
  The INSET IMAGE, the BUBBLES and the SOCIAL COMMENT are untouched by any of
  this, which is true by construction: each is drawn from its own record.
- ONE OVERRIDE RULE FOR THE TYPE AND THE LOCKUP, by request, and
  `releasePicks()` is the ONE place it happens. A manual pick holds until the
  BACKGROUND OR THE COMPOSITION changes, and then automatic takes over again;
  ordinary editing, ordinary re-rendering and every unrelated control leave a
  pick exactly where the writer put it.
  THAT CHANGES THE LOCKUP SHIPPED THE DAY BEFORE, where a pin was permanent on
  a card. The two chips sit beside the two swatches and should not have had
  two lifetimes, and `tests/card-logo.js` records the change where its old
  claim stood rather than quietly dropping it.
  THE LIST IS THE BRIEF'S OWN SECTION 4 and nothing more -- choosing a colour,
  uploading or replacing a photograph, panning it, zooming it, the gradient's
  switch, its strength, its height, and Place -- plus **Align**, which is the
  same fact on the other axis: Place moves the type to a different BAND of the
  picture and Align to a different COLUMN of it, and `wireSegmented()` serves
  both. Giving the two axes different lifetimes would be two rules for one
  idea. `tests/card-background.js` drives all nine through their own controls.
  A RELEASE IS NOT A CHANGE OF COLOUR. It hands the decision back, and
  `judgeInk()` / `judgeLogo()` may well resolve to the colour that was pinned.
- THE SWATCHES AND THE CHIPS SAY WHAT IS DRAWN, never what is stored, which is
  the brief's own wording: *the selected text color swatch should
  automatically reflect the current rendered text color.* There is NO third
  swatch, no Auto chip, no dropdown, no notification and no popup, by request.
  `syncInkRows()`, `syncLogoRow()` and `syncBgRow()` all mark from the
  resolved value, and `syncInkVars()` gives the caret, the placeholder and the
  selection the colour the canvas actually fills -- so an automatic card's
  editing chrome follows its background exactly as its type does.
- THE CONTROL IS ITS OWN ROW, between Background image and Gradient, which is
  the order asked for; every group below it moved down one `order` and nothing
  else changed, so the reference's own six rows are intact. It shows on
  Headline, Quote **and Text** (`data-styles="headline quote text"`), where
  `ctl-image` deliberately does not -- a text card takes no full-bleed
  photograph but does take a ground.
  IT COST THE TOOLBAR ONE WINDOW SIZE, 1440x900, and that is measured rather
  than estimated: the column went from 638px of content to **667** against
  638px of room there, so a size that fitted exactly now scrolls by 29.
  1366x768 and 1280x800 were already scrolling, at 506 and 538, and every
  larger size still shows all sixteen groups at once. The controls were NOT
  shrunk to buy the row back: room comes from the layout, never from
  compressing what is in it, and the column scrolling inside itself is what
  the workspace's layout rules already allow. The card is still 504x630 and
  480x600.
- THE ARTWORK IS DECODED BEFORE ANYTHING IS ENCODED. All six are fetched at
  boot with `onload => render()`, the same reason the two lockups and the
  three Commercial Break marks are, and the download handler awaits
  `bgPromise()` and repaints exactly as it already awaits `document.fonts` --
  a JPG showing the card's own ground where the preview shows the artwork is
  what cannot be allowed to leave the tool. `bgPromise()` resolves on an
  ERROR too, so a background that cannot be fetched never hangs an export;
  `bgReady()` stays false, the card draws its own ground, and the preview and
  the file still agree. Measured, the preview and the decoded JPG differ by
  at most **3 of 255** on every ground, which is JPEG quantisation.
- THESE SIX ARE TODAY ONLY, by request, and A BRAND DECLARES ITS OWN OR NONE.
  `BACKGROUNDS` is `BRAND.backgrounds` or, for the unbranded page, the six;
  a brand that declares none gets an EMPTY LIST and its page carries no control
  at all, because a control with no answers can only make the card wrong -- the
  rule the meme card's Align and the Franchise select already follow, and what
  the Commercial Break workspace still exercises. `buildBgRow()` guards on the
  element being absent, which is what lets one engine serve every page.
  THE SIX THEMSELVES STILL REACH NO OTHER BRAND: they were not designed
  against anyone else's palette. Jenna & Sheinelle declares FOUR OF ITS OWN
  instead -- see A SECOND BRAND above, where they are recorded -- so this note
  is about the ARTWORK rather than about the feature, and `ctl-bg` is no
  longer on one page alone.
  THE MEME CARD AND THE COMMERCIAL BREAK FAMILY ARE UNTOUCHED, and in two
  independent ways: the control names neither style, and `judgeInk()` returns
  early on `isMeme()` or `isCbCard()` whatever their state carries. Their
  blocks have never read the card's colour -- each carries its own `inkHex` --
  so a background colour could not reach them even if the gate were removed.
- THE PERMANENT RULES this work is built on:
  - A supplied background is drawn as its own file at the card's own size;
    nothing is recreated from a colour value and nothing is scaled. A
    background DECLARED as a colour is that flat fill and has no file at all;
    `bgRec()` is the one place a key becomes a record, so nothing can disagree
    about which of the two a ground is.
  - Automatic contrast is gated on a background the writer CHOSE, so an
    approved default composition is never re-judged.
  - The backdrop is sampled from what is actually rendered behind the TYPE,
    per line, scored by the worst line, and never as a whole-card average.
  - One colour decision serves the whole group; it is never taken per line or
    per word.
  - A manual pick for the type and for the lockup share ONE lifetime, and it
    ends only on a background or composition change.
  - A swatch or a chip shows the RESOLVED value, never the stored one, and no
    Auto control, notification or popup is added.
  - A colour and a photograph are alternatives at paint time only: neither
    destroys the other's record, its crop or the gradient's settings.
  - Every recorded hash and all six default exports stay byte-identical.

## A second brand — TODAY with Jenna & Sheinelle

- `social-templates/jenna-sheinelle/` is a BRAND RECORD AND A PAGE, not a
  second engine and not a fork. It loads `../social-card/app.js`,
  `../social-card/carousel.js` and `../social-card/style.css` unchanged and
  sets `window.__brand` above the script tags -- the same rule the export
  dialog follows, because the engine reads the record at boot. With no
  record every expression in `app.js` is the literal it replaced, which is
  what leaves `a14fcf56d18e9ea3`, `dadee5dc637029f2`, `3944407463` and the
  six default exports byte-identical. Same technique as `emFlags()`
  returning null and `alignLeft()`'s `!isMeme()`: GUARD THE READER, never
  fork the file.
- A BRAND OWNS FIVE THINGS and no geometry: the faces, the gradient's target
  palette, that palette again as solid card GROUNDS, the lockup and the meme
  caption boxes. It owned four until the grounds were asked for; the list is
  what it is rather than a round number, and it is still no geometry at all.
  That is measured rather
  than asserted -- the supplied `QUOTE TEMPLATES.jpg` is sixteen **1200x1500**
  tiles (four content types across Place and Align) carrying THIS ENGINE'S
  OWN placeholder copy with the face renamed, so the layouts are the ones
  already shipping. The ground measures rgb(201,237,251), which is `CARD_BG`
  itself.
- THE TYPE IS NEULIS NEUE FROM AN ADOBE FONTS KIT, which is the one thing
  here that is not self-hosted and cannot be. The engine answers that with a
  gate at both ends: the first render already waited on `document.fonts`,
  and the DOWNLOAD HANDLER now awaits the same promise and repaints before
  encoding if the faces were not in. A JPG set in a fallback face is exactly
  what must not leave the tool.
  LOADED IS NOT PRESENT, AND NEITHER IS `check()`. Both were measured:
  `document.fonts.load()` resolves when nothing matched, and
  `document.fonts.check("900 100px 'neulis-neue'")` returns TRUE when the kit
  serves only 400 and 700, because CSS font matching always finds a nearest
  face -- the advance of one string is identical at 600/700/800/900 and
  identical again at 100 through 500, two faces answering nine weights. So
  `faceServed()` reads the FontFace REGISTRY, which is the only thing that
  answers the question, and reports the misses on `window.__fontsMissing`.
  The kit shipped serving only **400 and 700 with italics, plus a 100
  hairline**, where the sheet asks for Black 900, Extra Bold 800 and Light
  300 -- so for a day the card drew three of its weights in the nearest
  face and said so. The web project was then republished with all three
  added, and the suite asserts `__fontsMissing` is EMPTY and that all five
  romans have DISTINCT advances (300:979.7 400:976.2 700:972.8 800:971.7
  900:970.7, measured) -- declared is not the same as distinct, and five
  declarations pointing at two files would collapse there.
  ITALIC IS STILL 400 AND 700 ONLY, which is the one gap left: a writer
  italicising a Light dek or a Black headline gets the browser's slant.
- THE WEIGHT TRAVELS WITH THE SIZE, which the TODAY cards do not do. The
  sheet names one at each size -- Black at 90 for a standard headline, Bold
  at 65 for a long one, Extra Bold at 90 for a short quote, Bold at 60 for a
  long one -- so `weightAt` is read in `styleWeight()`, the single place the
  canvas picks a face, and with no `weightAt` the expression is `st.weight`.
  The quote's floor is **60** for this brand against the TODAY card's 65.
- SPACING IS A PROPERTY OF THE FACE. The WORD SPACE is the big one: the
  0.21em the TODAY blocks add to every space makes a Neulis Neue headline
  about 9% too wide and costs a word a line, so a brand's `wordSpace` is
  null -- the face's own advance.
  A TRACKING IS ONLY TRUSTWORTHY ONCE ITS WEIGHT IS REALLY SERVED, which is
  the lesson from re-solving all of them when the kit gained Light, Extra
  Bold and Black: the values for those three had been fitted against the
  faces that were standing in for them. Each is solved by fitting the
  tracking that reproduces the sheet's own measured ink widths at the size
  AND weight the sheet names -- head 65 Bold 0.0095, head 90 Black -0.0017,
  quote 0.0015 across both its sizes, dek 50 Light -0.0281, eyebrow 0.0349,
  source 0.0429, caption 0.049.
  THE HEADLINE SHIPS AT 0.004, neither of its own two answers, and the
  card's 1000px measure is why: the sheet's widest 65pt line advances 999.0
  at 0.004 and 1002.6 at 0.006, so 0.004 is the ceiling at which the
  sheet's four-line break survives in the box the card has. At 90 Black
  that is 1.1% loose, which is inside the slop of measuring a JPEG and not
  worth making tracking travel with size the way weight does. `textHead`
  takes the Black answer outright, being Black at every size it sets.
- THE RESERVED BOX AND THE PAINTED BOX ARE NOT THE SAME ONE, and this is the
  trap worth knowing. `logoRect()` is what the TYPE is composed against and
  it must not move for any brand -- measured, a bottom-placed Jenna &
  Sheinelle card's dek inks to y1340 where the TODAY card's reaches 1331, so
  both set their copy in the same place. What moves is the ARTWORK: the
  sheet puts the mark at the OPPOSITE END from the type (ink y 55..144 with
  the copy at the foot, y 1366..1455 with it at the head), derived from
  Place exactly as `memeLogoSide()` is derived from where the captions
  landed. `logoDrawTop()` is read in `render()` and NOT in the three layout
  builders: threading it through them put the quote card's whole stack above
  the top edge of the canvas. Centre has no end to be opposite to and keeps
  the foot.
  `align.v` says the foot as **'original'**, never as 'bottom'. Testing for
  that literal reads correctly and is false on every untouched card.
- AND THAT TRAP WAS WALKED INTO, ON THE TEXT CARD, which is why the warning
  above is now followed by a worked example rather than left as advice. A
  TEXT card says where its block sits with `textPlace`; its `align.v` NEVER
  leaves `'original'` -- this file's own recorded invariant, asserted by
  `tests/card-text.js` -- and `'original'` means "type at the foot". So both
  of `logoDrawTop()`'s tests fell through and the mark went to the HEAD on
  every text card this brand made, while `layoutText()` went on building the
  copy from the head as well. Measured on the shipped card: the mark inked
  **y 49..142** and the copy started at **y 100**, a 42px overlap at every
  placement, and `text` was the ONLY one of the four styles that collided --
  headline inks 846..1284 and quote 974..1315, both clear.
  THE FIX IS TO READ THE FIELD THAT CARD ACTUALLY USES: Top and Centre put
  the mark at the foot, Bottom sends it to the head. Centre keeps the foot
  for the reason the headline card's own branch does -- a centred
  composition has no end to be opposite to.
- SO THE TEXT CARD IS COMPOSED AGAINST A **BAND**, not against a fixed top
  and a fixed guard, because once the mark can move the copy has to be built
  against whichever end the mark is NOT at. `textBand()` is that pair, and
  it is read off where the artwork ACTUALLY LANDS rather than written out
  twice: with the mark at the FOOT it returns `TEXT_TOP` and
  `logoRect().y0 - TEXT_LOGO_CLEAR`, the identical expressions the card has
  always evaluated; with the mark at the HEAD it returns the MIRROR,
  `TEXT_LOGO_CLEAR` below the artwork down to `H - SAFE_TOP`.
  **PLACE MOVES THE ROOM AND NEVER RESIZES IT**, and that is the measured
  property that makes a moving lockup safe here: both bands are **1158px**
  tall -- 100..1258 and 242..1400 -- because `SAFE_TOP` and
  `TEXT_LOGO_CLEAR` are the same number and the mark keeps the same
  `LOGO_BOTTOM_MARGIN` at either end. So no copy can fit at one placement
  and fail at another, and the fitting sweep's capacity is untouched.
  `logoGuard()` IS THE BAND'S FLOOR NOW and keeps its name, which is this
  repository's standing rule: its three readers -- the fitting sweep, the
  clip in the renderer and the warning -- all still mean the same line, and
  a mechanical rename would bury the change that matters. On a card whose
  mark has moved to the head it says the card's own bottom margin, which the
  function's own comment records so the name is not later read as a lie.
- THERE ARE **TWO** FLOORS AND THEY ARE NOT THE SAME ONE, which is the half
  of this that was got wrong first and was caught on a SCREENSHOT rather
  than by any number. `textBand().floor` is what the FITTING tests and it
  carries the mark's 100px clearance; `drawLines()` has a floor of its OWN,
  defaulting to `logoRect().y0`, whose job is to protect the ARTWORK. That
  function's comment said the second "cannot reach the composed cards" --
  true until the band could run PAST it, which is exactly what a
  Bottom-placed card on this brand does: the copy legitimately reaches 1400
  and the draw stopped at 1358, dropping the last line.
  THE TWO ARE MEASURED DIFFERENTLY ON PURPOSE, which is why the gap bites:
  the fit lands the last line's OWN ink on the floor, while the draw
  measures every line against `Hg`, which has a descender the line may not.
  On a foot-mark card the 100px clearance absorbs that difference; with the
  band running to the card's own margin there is nothing to absorb it.
  `textBand()` therefore returns a third value, `drawFloor`, and
  `layoutText()` hands it to `drawLines()` as `textFloor` -- the mechanism
  the meme card already uses, not a new one. With the mark at the foot it is
  `logoRect().y0`, the expression `drawLines()` already defaulted to, so
  nothing changes; with the mark at the head there is no lockup below the
  copy to protect and it is the canvas.
  **THE LESSON, WHICH IS THE REASON THIS IS WRITTEN DOWN:** every assertion
  I had written read the LAYOUT -- `hidden`, `bottomInk`, `rawTop` -- and
  every one of them passed while the card on screen was missing a line. A
  layout that says nothing is hidden is not a card that drew everything.
  `tests/jenna-sheinelle.js` now scans the CANVAS for its lowest inked row
  and asserts it is where the layout said the copy ends, at all three
  placements; put the old floor back and that check fails at Bottom with
  1346 against 1400, which is how it was confirmed to bite.
  WHAT IT COST, measured over every default card in the toolbox: of the
  **fourteen** default exports across the four workspaces, exactly ONE moved
  -- `jenna-sheinelle text`, the card being fixed. `dadee5dc637029f2`,
  `00a18fbaf8729e21`, `2eff58d4ca55a314`, `24c54c8809bad858`,
  `21c83cdf15bd72c1`, `b4b34e90474f781e` and `275844263992ebdb` are all
  byte-identical, and the TODAY text card still reports `rawTop` 100 with
  its mark on 1417 and its shifts 0 / 94 / 188 at the three placements.
- AND THE HEADLINE AND QUOTE CARDS NEEDED THE SAME BAND, which they did not
  get when the text card did -- so for as long as this brand has existed, a
  Bottom-placed card of either style left a large empty strip under its copy.
  Both walked their stack upward from `logoRect().y0 - gap`, which is right
  while the mark sits in that reserved box; with `logoOpposite` the artwork
  goes to the HEAD and the box is EMPTY. Measured before the fix: the
  headline's dek inked to **1282** and the quote's caption to **1313** of
  1500, leaving **218px and 187px of nothing** beneath them. The hole is
  deeper on this brand than it could be on any other because its mark is
  **93px** tall where the TODAY lockup is 34.
  `logoMoved()` IS THE ONE PREDICATE -- `logoDrawTop() < logoRect().y0` --
  read by `textBand()`, by both stacks' anchor and by their draw floor, so
  the four cannot disagree about where the mark is. It is FALSE for every
  brand that does not move its lockup, which is what makes each of those
  expressions the literal it replaced; and `logoDrawTop()` already returns
  the foot for Top and Centre, so **only Place = Bottom on this one brand
  moves, by construction rather than by a check**.
  THE FLOOR IS `textBand()`'s OWN, `H - SAFE_TOP` = 1400, so all four styles
  on the brand agree on one line rather than each keeping a gap to a mark
  that is not there. `GAP_DEK_LOGO`, `GAP_QUOTE_LOGO`, `LOGO_BOTTOM_MARGIN`
  and `logoRect()` are untouched and still mean what they say.
  THE DESCENT `footBaseline()` SUBTRACTS IS 'Hg's AND NOT THE LAST LINE'S
  OWN INK, for two reasons: it is what `drawLines()` measures its floor
  against, so a line placed here can never be refused there; and it does not
  depend on which glyphs the writer typed, so the whole stack does not shift
  when a descender appears on the last line. On the quote card the style
  handed over is the LOWEST VISIBLE block's, chosen with `stack()`'s own
  `!lines.length && !show` test written once, so the two cannot drift.
  **AND THE SECOND FLOOR HAD TO MOVE WITH THE STACK, which is this file's own
  recorded trap walked straight back into.** `drawLines()` keeps a floor at
  `logoRect().y0` to protect the artwork, and the new dek baseline is 1389
  against it -- so without `footDrawFloor()` the dek and the caption are
  simply never painted. Confirmed by writing the old floor back: the layout
  still reports `bottomInk` 1400 while the canvas inks only to **1343**, and
  every layout assertion passes. Only the pixel scan sees it.
  WHAT IT COST, measured rather than assumed. The sweeps' gate is
  `rawTop >= placeLimit()`, and moving the stack down raises `rawTop`, so a
  larger size could in principle be chosen -- over four headlines and three
  quotes spanning one line to five, **not one size or line count moved**, because
  the ladder is bounded by line count and its floor and never by the centre.
  Contrast IMPROVES, the type sitting deeper in the scrim: the eyebrow 3.41
  to **3.67** and the quote 3.61 to **3.70**, with the note still quiet. An
  inset picture is re-placed by the existing `rescueImage()` with no overlap
  at any of the three placements.
  TWO OF THE FOURTEEN DEFAULT EXPORTS MOVED and they are the two being
  fixed: `jenna-sheinelle headline` is `4f2d7dccd89d33bb` / `71691ed02be7c5eb`
  and `jenna-sheinelle quote` is `0f9b3dde568222c4` / `8adca14bf45272fb`,
  where they were `521c130f60e35b4b` / `f5a57b4b0ab0bbd2` and
  `5827c44b3a188eda` / `f208fc463d4b2f7f`. The other twelve, Jenna's own text
  and meme cards included, are byte-identical.
  `tests/jenna-sheinelle.js` READS THE CANVAS, as the text card's scan
  already does and for its reason, with ONE correction that matters: that
  scan looks for DARK pixels because the body copy is charcoal, and these
  two set WHITE type, so the same detector would find nothing and pass
  vacuously. It is near-white here, with the lockup excluded by
  `logoMarkRect()`. Top and Centre are pinned to the pixel at their
  before-figures, which is what says the change is scoped to the mark having
  actually left its box.
- THE PLACE CONTROL WAS ON ONE PAGE'S MARKUP AND NOT THE OTHER'S, which is
  the SECOND time that has happened and is worth a line of its own. The
  engine supported it in full -- `wireSegmented` binds `#textPlaceY` by id
  and every call site guards on the element being absent -- so the Jenna &
  Sheinelle workspace simply had no control, silently, while the field it
  writes worked perfectly. A control the engine knows about belongs in every
  page that loads that engine; `tests/jenna-sheinelle.js` now asserts the
  group is on screen with its three buttons, driven through
  `window.__carousel.setStyle('text')`, because `setState` alone leaves the
  text panel hidden and a check that reads the markup would have passed on
  the broken page.
  `ctl-bg` STAYED OFF THIS PAGE for a while, deliberately and not by the same
  oversight -- the six TODAY grounds are that workspace's own artwork and this
  brand declared no backgrounds at all. It is ON the page now, carrying FOUR
  grounds of this brand's own; see THE GRADIENT'S PALETTE, AS SOLID GROUNDS
  below.
- THE GRADIENT'S PALETTE, AS SOLID GROUNDS. This brand's four approved
  gradient colours are offered as FLAT CARD BACKGROUNDS as well -- Orange
  `#ea6f30`, Red `#c33d31`, Rose `#c46693`, Plum `#734a70` -- on the same three
  styles the TODAY page offers its six on (Headline, Quote and Text; a meme
  card's panels are its pictures). `backgrounds` in `brand.js` names them with
  THE SWATCHES' OWN KEYS AND HEXES, which is what makes "the same palette"
  checkable rather than asserted: a colour added to one list and not the other
  is a visible mismatch, and `tests/jenna-sheinelle.js` compares the two lists
  rather than a copy of either.
  A RECORD IS A FILE OR A COLOUR, and that is the whole of the engine change:
  `bgRec()` is the ONE place a key becomes a record, `bgOn()` asks it whether a
  ground exists, and `bgImg()` answers null for a record with no `file`. Every
  TODAY record carries a file and no hex, so each of those expressions is the
  literal it replaced -- which is what says all **fourteen** default exports
  across the four workspaces are byte-identical, measured before and after
  rather than reasoned about. `bgReady()` and `bgPromise()` needed NOTHING:
  both already answer "nothing to wait for" when `bgImg()` is null, so a
  colour is ready by construction and an export never waits on one.
  NO STYLESHEET CHANGE EITHER, and that is not luck: `.bg-swatch` is
  `background: var(--bg-swatch, #ffffff) center / cover no-repeat`, which takes
  a bare colour -- the *None* chip has always put `CARD_BG` in that property.
  So a colour chip IS its colour, with `background-image: none` and no preview
  asset; `assets/backgrounds/build-swatches.py` writes previews for FILES and
  has no business here.
  THE TYPE AND THE LOCKUP PICK THEMSELVES against one, through the
  `bgChosen()` gate the six TODAY grounds already use, and THE ANSWER IT GIVES
  IS THIS BRAND'S OWN RECORDED ONE -- which is the confirmation that no new
  rule was needed rather than a coincidence. Measured with the engine's own
  `contrast()` over these flat fills, and with the scrim off the backdrop under
  the type IS the fill:

  | ground | white | charcoal | type | logo white | logo colour | mark |
  |---|---|---|---|---|---|---|
  | Orange | 3.08 | **3.66** | **charcoal** | 3.08 | 1.38 | white |
  | Red | **5.21** | 2.16 | white | 5.21 | 1.22 | white |
  | Rose | **3.70** | 3.04 | white | 3.70 | 1.15 | white |
  | Plum | **7.14** | 1.58 | white | 7.14 | 1.68 | white |

  ORANGE IS THE ONE GROUND THAT TAKES CHARCOAL, which is EXACTLY what this
  brand's own `memeBoxes` note already says of the same four colours --
  *"charcoal stays on White and Orange and the three darker fills take white
  type"*. The shared automatic rule reached a second surface and gave the
  brand's established answer.
  AND THE LOCKUP STAYS WHITE ON ALL FOUR, white clearing the 3:1 bar on every
  one, so `judgeLogo()`'s *"flip only when white cannot be read"* never fires.
  THE TEXT CARD IS THE CASE THAT MATTERS there: with no background it takes the
  COLOUR mark by `logoFallback()` -- the one default card the second lockup
  moved -- and on a chosen ground `judgeLogo()` runs and correctly overrides
  that, the colour mark reading 1.15-1.68 on these fills.
  WHICH MARK WAS DRAWN IS READ OFF THE PIXELS, and SATURATION WILL NOT SERVE
  on this card: over a saturated ground the WHITE mark's own antialiased edge
  reads 162-189, which is the colour mark's range -- the discriminator
  `tests/card-logo.js` uses over flat photographs reports the wrong mark here.
  Measured with each pinned in turn, the white artwork draws **2,895 to 3,459
  near-white pixels** inside `logoMarkRect()` on every one of these grounds and
  the colour mark draws **exactly ZERO**, its brightest pixel reaching only
  131-134. A metric that is right on one backdrop is not right on every
  backdrop.
  THE SCRIM TURNS ITSELF OFF and the writer's settings are KEPT, for nothing:
  `gradientOn()` already ends `&& !bgOn()` and `syncGradientEnabled()` derives
  the checkbox and both sliders from it. Measured across a colour ->
  photograph -> colour round trip, Strength and Height come back to the digit.
  IT COSTS THE TOOLBAR THE SAME WINDOW SIZE IT COST TODAY, measured rather
  than estimated: the column goes to **667px of content against 638px of room**
  at 1440x900 -- the identical pair recorded for the TODAY page -- so that size
  scrolls by 29 where it fitted exactly. 1366x768 and 1280x800 were already
  scrolling. No control was shrunk to buy the row back, which is this
  repository's standing rule, and the card is still **504x630**.
  A NEW CARD DOES NOT INHERIT THE GROUND. `blankDoc()` is a snapshot of the
  start-up document and `bgKey` starts null, so a new card opens on *None* --
  exactly as on TODAY. The Commercial Break's `cbColour` is the one named
  exception to that rule and was asked for in those words; this was not.
- THE GRADIENT RAMPS TO THE PURE SWATCH AND THEN HOLDS IT, which is a
  different shape from the grey scrim and is measured: the ground is still
  flat at y730, the swatch is reached by y1050 and the last 450px are that
  colour unbroken. So `BRAND_RAMP` is 0.42 of the band and `BRAND_SOFT` 0.6,
  fitted over seven sampled alphas; this card's own 1.15 is slower at the
  onset and would still be 30% short of the colour at the foot. A brand's
  deep end is its OWN colour, so `gradNeutral()` returns the swatch and the
  near-black pivot does not apply -- pulling it toward black past 0.70 would
  put a different colour on the card than the one that was picked.
  `gradSide()` is untouched, so text at the foot puts the scrim at the foot,
  text at the head mirrors it and centred text has none.
- A BRAND WITH ONE FAMILY STARTS THE TEXT CARD ON ITS **'sans'** ENTRY.
  `textHeadKey` defaults to 'serif', which is the display face this card was
  built around -- but `TEXT_HEADS.serif` carries Libre Bodoni's own weight
  and tracking, so a one-family brand drew its text headline at Bold 700
  with a serif's tracking while its record asked for Black. Measured: the
  block reported weight 700 against the 900 named. The font control is
  hidden in that case, so nothing could ever have moved it off the wrong
  entry; `SANS === SERIF` is the test.
- ONE LOCKUP AND ONE FAMILY MEAN NO CONTROL FOR EITHER. The artwork is white
  only and the sheet uses white throughout, so the colour choice is hidden;
  everything is set in Neulis Neue, so the font choice is too. A control
  with one answer can only make the card wrong -- the rule Align already
  follows on the meme card. It is `data-brand-off` rather than `hidden`,
  because `assets/carousel.js` recomputes every `data-styles` group on each
  style change and would put a bare `hidden` back.
- `assets/jenna-sheinelle/build-logo.py` crops the supplied artwork to its
  ink, the same pattern and the same reason as `build-icons.py`: about 30%
  of the file is transparent padding, and `logoRect()` anchors by the BOX,
  so padding would shift the mark off the card's axis and draw it smaller
  than the width it was given. Cropped it is 206x94 and pure #ffffff, drawn
  203 wide, which is what the sheet measures.
- A MEME CAPTION'S INK FOLLOWS ITS OWN STRIP, measured rather than listed:
  `memeBoxInk()` picks whichever of charcoal and white has the better
  contrast against the fill the canvas actually paints. White and Orange
  take charcoal, Red, Rose and Plum take white, and a colour nobody has
  added yet is answered correctly too.
- ITS OWN DRAWER, `jenna-sheinelle`, named by the brand so the ONE adapter
  serves both workspaces rather than being copied for the second.
- AND THEN A SECOND LOCKUP ARRIVED, full colour, so the choice came back. The
  note above says a dark version would be needed to bring it back; this is
  that version, and NO MARKUP CHANGED to show it -- `.ctl-logo` was already on
  the page and `off('.ctl-logo', LOGOS.length < 2)` simply stopped firing.
  THE COLOUR MARK IS THE LIGHT-BACKGROUND ANSWER, which is measured rather
  than described. Its alpha-weighted ink is **rgb(186, 94, 114)**, dominant
  `#c46693` -- the brand's own **Rose** swatch -- and against white it reads
  **4.26:1** where white reads 1.09, while over a near-black photograph white
  reads 19.33 against its 4.93. So white still wins on every dark picture and
  the pair divides exactly where the feature is for:

  | backdrop | white | colour | drawn |
  |---|---|---|---|
  | pure white photo | 1.09 | **4.26** | colour |
  | photo 220 | 1.26 | **3.11** | colour |
  | photo 190 | 1.71 | 2.29 | colour |
  | photo 150 | 2.72 | 1.44 | white |
  | photo 60 | 10.15 | 2.59 | white |
  | pure black photo | 19.33 | 4.93 | white |
  | `CARD_BG` pale blue | 1.14 | 3.45 | see the text card below |

  AT PHOTO 190 NEITHER COLOUR CLEARS 3:1 and the stronger is still taken,
  which is `judgeInk()`'s own recorded rule -- nothing claims the contrast is
  sufficient, and no third mark is invented.
- THREE READERS WERE GENERALISED AND NOT ONE THRESHOLD MOVED, which is this
  repository's standing shape: GUARD THE READER, NEVER FORK THE FILE. The
  TODAY card's `LOGOS` is `[white, black]`, so for it every one of these IS
  the literal it replaced, and that is what says `a14fcf56d18e9ea3`,
  `dadee5dc637029f2`, `3944407463`, `c2fa0c9799848332`, `275844263992ebdb`
  and `2eff58d4ca55a314` hold BY CONSTRUCTION.
  `judgeLogo()` weighed `logoInk('white')` against `logoInk('black')` and
  weighs `LOGOS[0]` against `LOGOS[1]`. `logoInk()` already measured each
  FILE's own ink, alpha-weighted and memoised, which is precisely why a
  gradient wordmark needed no case of its own.
  `logoFallback()` was `isText() ? 'black' : 'white'` and is
  `isText() ? LOGOS[LOGOS.length - 1].key : LOGOS[0].key`.
  `buildLogoRow()` titled every chip `"${name} TODAY logo"`, which on this
  page would say "Colour TODAY logo" for a mark that is not the TODAY one; a
  brand names its own with `logoName`, and with no record the expression is
  the string it replaced.
  SO THE ORDER IN `brand.js` IS LOAD-BEARING: white first is the primary, the
  mark the sixteen reference tiles use and what automatic resolves to while
  white can still be read.
- THE TEXT CARD TAKES THE COLOUR MARK WITH NO PHOTOGRAPH, and it is the ONE
  default card this work moved -- deliberately, and recorded here rather than
  left to be found. That card has no picture and no scrim, so its mark sits on
  the pale `CARD_BG` where white measures **1.14:1** and the colour mark 3.45.
  It is the rule the TODAY text card already follows in taking black, reaching
  a second brand through `logoFallback()` rather than through a second rule.
  IT IS A DEPARTURE FROM THE REFERENCE SHEET, which sets white on all sixteen
  tiles including its text ones, and it was asked for in those terms after the
  two ratios were put side by side. Everything else is untouched: of the
  fourteen default exports across the four workspaces, `jenna-sheinelle text`
  is the only one that moved, and the other three Jenna cards -- headline,
  quote and meme -- are byte-identical.
- THE SCRIM EXEMPTION DOES NOT TRANSFER TO THIS BRAND, and that is STRUCTURAL
  rather than a disagreement between two rules. `tests/card-logo.js` pins that
  a TODAY card with the scrim ON does **not** flip over a pure white
  photograph, because the backdrop under its mark is the scrim and white never
  falls below 3.76:1 there. This brand sets `logoOpposite`, so a bottom-placed
  card puts the type -- and therefore the gradient, which follows Place -- at
  the FOOT while the mark sits at the HEAD. Measured on a pure white photo
  with the scrim on: the backdrop beside the TODAY mark is **rgb(112,125,134)**
  and beside the Jenna mark **rgb(251,251,251)**, the bare picture. So the
  Jenna card correctly flips where the TODAY card correctly does not, and BOTH
  HALVES ARE PINNED so neither is later "fixed" into agreeing with the other.
- BOTH FILES SHARE ONE BOX RATIO, and this is the half that would have shipped
  a 2px fault. `logoRect()` derives the drawn height from `logoImgOf()` -- THE
  RESOLVED MARK'S OWN NATURAL SIZE -- and the type, the dek gap, the bubble
  guard and `textBand()` are all composed against that rect, so two files of
  different proportions move the composition on every flip. That is the fault
  this file already records for TODAY, whose two lockups are both 720x98.
  AND THE TWO ARTWORKS DISAGREED, measured at several alpha thresholds:

  | threshold | `logo-white.png` | supplied colour |
  |---|---|---|
  | alpha ≥ 1 | 206x94 → **2.1915** | 1389x624 → 2.2260 |
  | alpha ≥ 64 | 205x92 → 2.2283 | 1387x622 → 2.2299 |
  | alpha ≥ 200 | 204x91 → 2.2418 | 1385x621 → 2.2303 |

  The colour file is steady at 2.226-2.234 at every threshold because it is
  1389px wide; the white file reads 2.1915 only at `alpha ≥ 1`, which is where
  `getbbox()` crops, because on a 206x94 file ONE ROW of antialiasing at each
  edge is 1.6% of the height. So the committed white mark is about **1.5px
  taller than its own artwork**, and at `LOGO_WIDTH` 203 the two files give
  **h 93 and h 91**.
  THE FIX IS NOT TO RE-CROP THE WHITE FILE, which would move every Jenna card
  and every recorded export for a correction nobody asked for. `build-logo.py`
  pads the colour mark into the white mark's own box instead -- scaled to the
  full width of an **824x376** canvas, whose ratio is exactly 206x94, and
  centred, so the 3px of slack above and below IS the fringe the white file
  already carries. Nothing is stretched: the residual is **0.0479%**, which
  the script asserts is under 0.1%, and it asserts the two ratios are equal.
  FOUR TIMES RATHER THAN TWO OR THREE, measured: the fringe has to divide
  evenly or the mark sits half a pixel off its own centre. k=2 leaves 3px (off
  centre) at 59KB, k=3 divides but rounds the artwork to a 0.13% stretch at
  94KB, k=4 leaves 6px and holds the stretch to 0.05% at 132KB. Correctness
  over bytes.
  `tests/card-logo.js` READS `logoRect()` OFF THE LIVE ENGINE with each mark
  pinned in turn, on all four styles, rather than trusting the files -- and it
  was confirmed to bite by writing the unpadded mark and watching it report
  `93 vs 91` on the headline and quote cards and `499,1358,93 vs 499,1360,91`
  on the text and meme ones.
- `LOGOS.length < 2` IS NO LONGER EXERCISED BY ANY BRAND. The guard stays in
  `app.js` for the next one, the way the registry's optional `art` field does,
  and `tests/card-logo.js` §4 -- which was *"a brand with one lockup is never
  judged"* -- is re-pointed at THE RULE REACHING A SECOND BRAND rather than
  deleted.
- THE SUITE'S LOWEST-INK SCAN WAS A COLOUR HEURISTIC AND HAD TO BE RE-BASED,
  which is worth recording because it is the same class of fault as the one it
  was written to catch. `tests/jenna-sheinelle.js` finds where the drawn copy
  ends by scanning for DARK pixels, on the stated grounds that *"the lockup is
  white"* -- true for exactly as long as this brand had one mark. The colour
  lockup sets "Sheinelle" in a plum around **rgb(115,74,112)**, every channel
  under the 120 threshold, so the scan found the artwork and reported the copy
  ending at 1449 against the layout's 1234. It excludes `logoMarkRect()` now,
  which is the ONE place the drawn box is computed and what the draw itself
  reads, so the exclusion cannot drift from what was painted.
- THE CHIPS SAY WHAT IS DRAWN, as they do on the TODAY card: two of them, no
  third, clicking one pins it one-way on that card, and `releasePicks()` hands
  the decision back on a background or composition change. `.logo-pick.is-colour`
  is white, the backdrop that shows a rose-and-orange wordmark and the kind of
  ground the mark is for.

## Social placements

- `assets/safe-areas.js` says where a platform CUTS a card, in the card's
  own coordinates, and it exists for a single caller: `card-core.js` places
  the Cooking Club lockup against `visible('ig-grid', W, H).x0` rather than
  against the card's own edge. That is what makes the corner's 58 and 390
  self-documenting instead of a bare 37.5 copied into the Food engine. A
  crop is a centre crop to the placement's aspect DERIVED from the card's
  own size, so both branches are right for any shape: the grid's 3:4 is
  PORTRAIT, so a 4:5 card and a square card lose their sides and only a
  card taller than 3:4 loses its top and bottom.
- THERE IS NO ON-SCREEN PLACEMENT CONTROL, and that is a decision rather
  than an omission. `assets/safe-guides.js` added one — a placement
  dropdown, a guides checkbox, dimmed crop bands over the canvas, a crop
  preview and a question before a download — and it was REMOVED BY REQUEST.
  Do not re-add it as a missing feature. It went whole: the file, both
  `<script>` tags, the `confirmExport()` call in each engine's download
  handler, both engines' `protectedRects()` (whose only job was naming
  blocks for that warning), and the `.safe-layer` / `.placement-*` styles.
  `safe()`, `check()` and `warning()` went from the module with it, as did
  the Reels and Stories entries, whose interface insets rested on published
  figures that could not be checked against a primary source and were
  labelled as assumptions. All of it is in the history; if the guides are
  ever wanted back, recover them from there rather than rebuilding them
  from memory.
- The module is still SHARED rather than folded into the Food engine, even
  though only that engine reads it, because the crop arithmetic belongs in
  one named place. The Carousel Builder no longer loads it at all, having
  no use for it, and `tests/safe-areas.js` checks that both pages stay that
  way — no placement control, no guide layer, nothing drawn over either
  card.
- THE LOGO FIX IS IN THE CARD, NOT IN ANY PANEL. It is the corner geometry
  recorded under the Food template below, and it is what the suite measures:
  the lockup's ink inside the grid's cut line at the same 20px it keeps off
  the top, at its own 180px size, in a 390px corner. Removing the panel left
  every recorded hash byte-identical — `3185385877`, `a14fcf56d18e9ea3` and
  `dadee5dc637029f2` — and the six default exports byte-identical too, which
  is what says a guide never reached a canvas.

## The Food template — TODAY Cooking Club

- `social-templates/food/` is its OWN engine, and that is the point. The
  Carousel Builder's `app.js` carries byte-exact hashes and three layouts of
  its own, so the way to keep Food from moving it is not to share a file with
  it. What IS shared is everything already standalone: `toolbox.css`, the
  self-hosted faces, `smart-punctuation.js` and the proofreader. What is
  PORTED, mechanism and comments intact, is the proven machinery — the
  capability probe and `setStyle`/`measureLine`, the greedy `wrap` whose
  one-character breaks keep the overlay's caret offsets on the canvas's
  glyphs, the transparent contenteditable overlay, the photo panel with its
  pan and zoom, and the quality-1 export. Porting it is deliberate
  duplication: the alternative is finding the same bugs twice.
- Every number comes off the two supplied 1200x1500 mockups, and the ones
  that matter are: the headline is **Source Sans 3 Black at 90px** (measured
  — "Pumpkin Spice Latte Is" inks 906px in the mockup and 908 in that face at
  that size), ink is the Charcoal already here (the mock reads 54,58,67), the
  text is inset 21 across and the line gap is 14, the stars are 54x49 at a 64
  pitch against a 31 cap, the brand coral is **#FF503C** exactly as the logo
  artwork carries it, and an empty star is outlined #CCCCCC. The box's
  HEIGHT is not the mockups' 94 — see below. (The mockups also carry a white
  swipe arrow, ~124 wide with a soft shadow, under the copy. It was removed
  from every Cooking Club card by request — see the arrow note below.)
- A box's height is the FACE's own ink band, never `Hg`. `Hg` measures the
  cap at 59 and the descender at 19, but real title-case copy inks **67**
  above the baseline, because the dot on an `i` or a `j` rises above the cap
  and the ascenders reach 64; accented capitals reach 78. Built from `Hg`,
  every line sat with NOTHING above it and 8 to 11 below — the ascenders had
  eaten the top pad and all the slack had fallen to the bottom, which is
  exactly what the mockups do too (2 above, 7 to 10 below). `faceBand()`
  measures `Hdfklbtgjpqy` once per size instead (0.744 and 0.211 of it,
  linear), and the box is that band plus the padding: 98 at 90px.
- Each line's OWN ink is then centred in its box: the band a line inks varies
  by 24px at this size — all caps 62, with a descender 86 — so one baseline
  cannot sit them all evenly. The boxes and the gaps between them do not
  move, which is the rhythm the eye reads; only the type inside each does.
  Known cost, measured: the overlay is one contenteditable with a uniform
  line height, so a per-line baseline drifts the caret vertically by up to
  12px at 90px between an all-caps line and one with descenders (0 to 2 for
  ordinary title case). The ink is 86 in a 112 line box, so the caret stays
  over the glyphs and the horizontal mapping — the one that decides which
  character a click picks — is untouched. The suite hit-tests it.
- The padding is on the ADVANCE, never on the ink: `boxW = measureLine(line)
  + 2 x PAD_X`. That is also why the suite checks the box against the
  measured line rather than against where the ink happens to start — an `M`
  and an `A` have different side bearings and always will.
- All of it scales with the headline size, as em factors — PAD_X 0.2333,
  PAD_Y 0.0667, GAP 0.1556, the rating 0.53 — so shrinking the type keeps the
  proportions rather than stranding 21px of padding under 65px type.
- THE SWIPE ARROW IS GONE, from all three Cooking Club cards, by request.
  It was `drawArrow` / `arrowBox` in `card-core.js`, a Show-arrow checkbox
  with Below/Beside on the headline card, and a checkbox on the cover; all
  of it is removed, state and controls included, and the Recipe card never
  had one. Two measured consequences, neither of them cosmetic:
  the headline card's group is anchored to the BOTTOM inset, so with
  0.267em of gap and a 0.578em arrow no longer under it the whole
  composition DROPS 76px and the last white box now sits on the 120px inset
  itself (bottom 1380) — which is what moved the recorded hash to
  `3944407463`; and on the cover a THREE-line headline now fits outright
  (66px with a date, 83 without, where it used to need the arrow hidden),
  while a four-line one is still 8px over even with the date cleared, so
  the warning's old advice to "hide the arrow to give it a line" was
  re-derived rather than re-worded and now offers only shortening.
- The corner is TOP-LEFT. It was top-right until the lockup was asked to sit
  top-left on every template; the triangle and the lockup moved together, as
  one device, because the logo is the corner's content and a lockup placed
  alone would have left an empty coral shape behind it. `drawCorner()` is the
  one place it is drawn and therefore the one place that decides the
  lockup's distance from the top and from the left — the same
  `CORNER_CLEAR` on both, on every card that draws a corner, which is what
  "positioned consistently" means here. Mirroring it cost the headline card's
  recorded hash and nothing else: see the hash note below.
- The corner is 390 legs, `CORNER_CLEAR` is 20, and the TRIANGLE is what gets
  derived — which is the second time that relationship has turned round. The
  triangle first followed the logo
  (`TRI = LOGO_W + LOGO_H + 2 x MARGIN + MARGIN x sqrt(2)`, the arithmetic of
  fitting a box into a 45-degree corner with the SAME clearance on the top
  edge, the side edge and the diagonal, which gave 351 around a 150 logo at a
  margin of 19, and 440 before that, which took too much of the photograph);
  then the triangle was fixed at 351 and the same equation was solved for the
  clearance, which gave 20 at a 180 logo. Now the CLEARANCE is the constant
  and the triangle follows the LOCKUP'S X, because that x is no longer 20.
- THE LEFT CLEARANCE IS MEASURED FROM WHAT A VIEWER SEES, not from the card's
  own edge, and that is the whole of the Instagram grid fix. The profile grid
  draws a 4:5 card at 3:4, which keeps the full height and takes 37.5px off
  each side; the lockup's ink started at 20, so 17.5px of the official mark
  was cut off in the grid, on both cards that draw this corner. `GRID_INSET`
  is `SafeAreas.visible('ig-grid', W, H).x0` — read from the shared table,
  never typed — and `LOGO_X` is that plus the clearance, 58. The TRIANGLE
  still bleeds to the card's physical corner, because it is a bleed graphic
  and losing a slice of coral costs nothing; only the lockup moves, and the
  triangle grows to keep the same air around it:
  `TRI = LOGO_X + LOGO_W + CLEAR + LOGO_H x DIAG_INK + CLEAR x sqrt(2)`, 390.
  That is the OLD equation with the lockup's x no longer equal to its y —
  feeding `LOGO_X = CLEAR = 20` back in gives 351.9, the corner it replaces —
  so it is the same rule, not a new one. Measured off the rendered canvas
  afterwards: 20.5 off the crop line, 20 off the top, 20.1 off the diagonal.
  Do not shrink the lockup to fit a smaller corner: 180 is the size every
  Cooking Club card draws, and `tests/safe-areas.js` measures its ink inside
  the crop rather than trusting the number.
- The logo's clearance is measured to the ARTWORK, never to its bounding box,
  and that is the whole reason a 180 lockup fits a corner sized for a 150
  one. The binding corner of the LOGO's box is whichever one faces the
  diagonal, so moving the triangle to the top-left swapped it from the
  lower-left to the lower-RIGHT. Either is EMPTY in this lockup — the
  rainbow, the three centred lines and the cutlery sit away from both — but
  not equally, and the number was RE-MEASURED rather than assumed: over the
  asset's inked pixels `max(v - ratio x u)` reaches 0.6215 toward the
  lower-left and **0.6354** toward the lower-right, where the bounding box's
  own corner would be 1.0 — in the 45-degree direction the ink reaches 64%
  of the way down the box. `LOGO_DIAG_INK` is that number,
  `build-logos.py` prints it for each lockup so it can be rechecked if the
  artwork is resupplied, and
  `CORNER_CLEAR = (TRI - LOGO_W - LOGO_H x LOGO_DIAG_INK) / (2 + sqrt(2))`
  is 20 at 180 wide — and 20 on EITHER side, because the two reaches differ
  by too little to move a rounded pixel (19.75 against 20.41), which is why
  mirroring the corner needed no change to the lockup's size and the
  measured clearance still reads 20 top, 20 left, 19.8 off the diagonal.
  Placed by the bounding box the same logo would have
  2.4px of air; placed by its ink it has 20, which is MORE than the 150
  lockup had. Measured off the rendered canvas: 20 top, 20 right, 20.5 off
  the diagonal. The mockups agree rather than disagree — re-measured,
  example 1 is a ~347 triangle around a logo whose ink is 180x165, clearing
  23, 21 and 14 — and the note that used to stand here, that the mock's
  lockup crosses the diagonal onto the photo, was a bounding-box reading of
  that same empty corner.
- A stroked star is drawn on a SMALLER path than a filled one, by a measured
  amount: a star's point is 36 degrees wide, so a mitred join there runs out
  to `stroke / (2 sin 18deg)` — 1.62 times the stroke — and the outlined
  stars measured 58px against the filled ones' 46. `MITRE` is that constant
  and the inset is what makes all five stars identical, which the brief asks
  for in those words.
- The stars are a drawn path, never a glyph or an emoji: a font renders
  differently wherever the tool is opened, and a glyph cannot be half filled
  without a second font. A half star is the coral outline with its left half
  clipped and filled.
- `Place` is Bottom or Centre and nothing else. A top-placed group would run
  into the corner, and the mockups show exactly two compositions — centred,
  and lower-left. The layout proves it rather than trusting it: a box is
  inside the corner when `x + y < TRI` — the box's TOP-LEFT corner is the one
  that reaches the diagonal first now — and a layout where any box is counts
  as overflow, so the fitting sweep moves away from it. `hitsCorner()` is the
  single predicate every card keeps out with, which is why moving the corner
  carried the headline card's sweep with it and needed no change in `app.js`
  at all. What flipped is WHICH compositions are legal: a left-aligned
  headline high on the card is the one that must now move, where a
  right-aligned one was before.
- The headline card's copy is TYPESET, not merely wrapped, and the pass is
  PORTED from the Carousel Builder with its mechanism and comments intact --
  `TYPESET`, `endsPhrase()`, `lineFault()`, `isolatedCount()`,
  `breakCandidates()` and `polishLines()` now sit in `card-core.js`. The two
  engines deliberately do not share a file, so this is the duplication that
  buys Food the proven behaviour rather than the same bugs found twice. The
  only change the port needed: the Social Card hard-codes its measure as
  `BOX_W` and here it is an argument, because this headline's measure moves
  with the size sweep. No threshold was touched.
  It is GATED and must stay gated: it does nothing unless greedy wrapping
  left a real fault, which is what leaves the default card's hash
  byte-identical and is why wholesale rebalancing was rejected upstream --
  measured there, minimising line-length variance turned a clean descending
  rag into a zigzag. The suite pairs every rule with a near-miss it must not
  touch, for that reason.
- A MANUAL BREAK is a newline in the card's text, and two measurements decide
  the whole mechanism. U+2028 and U+2029 render NO line break in Chromium --
  not under `pre-wrap`, `pre-line`, `pre` or `normal` -- so a sentinel
  character is not available; only LF breaks. And
  `execCommand('insertText', '\n')` in a `plaintext-only` contenteditable
  inserts no newline at all: Chrome builds a DIV, so the element renders the
  break while `textContent` never sees it and every offset in `app.js` would
  be wrong. Do not reach for either again.
- So the CLEAN TEXT is the model. `clean` holds the writer's characters with
  hard breaks as LF and no soft breaks in it at all; the overlay holds the
  same string with the canvas's chosen soft breaks swapped in for spaces,
  which is LENGTH-PRESERVING and so keeps every caret offset 1:1 -- the
  invariant the whole overlay rests on. Both kinds of break are an LF on
  screen and cannot be told apart there, which is exactly why the model is
  kept separately. `writeDisplay()` is the one place the overlay's text is
  assigned and `syncModel()` the one place the model follows an edit, by
  prefix/suffix splice. The subtle cases fall out of that rather than being
  special-cased: backspacing at the start of a SOFT-wrapped line deletes a
  space from the model and joins the words, and at a HARD break deletes the
  LF and takes the break out.
- `wrapBalanced()` splits on LF first and wraps and balances each segment on
  its own, so a hard break is never moved and the copy either side of it is
  still set properly. Splitting first is also what keeps a hard break out of
  `breakOps()`, whose `/\s/` matches a newline and would otherwise treat the
  writer's break as an ordinary opportunity -- the bug that made Enter
  unusable here. Rejoining the lines with newlines gives back a string of the
  same LENGTH, because both the split and `sliceLines()` consume the one
  character they break on.
- Enter ABSORBS the space it stands in for and Backspace PUTS IT BACK, so the
  two are exact inverses. Without the first the line keeps a trailing space,
  and on this card the white box is sized to the measured line, so the space
  would show as a wider box; without the second, breaking between two words
  and changing your mind would run them together. Enter is refused where it
  would only make an empty line -- at the start, at the end, or beside a
  break that is already there -- which is what keeps a blank white box off
  the card however hard the key is hit.
- The headline card's photograph ROTATES, and the rotation is two numbers on
  the panel -- `quarter` turns from the buttons and `fine` degrees from the
  slider, +/-15 -- never a change to the upload. Nothing is re-encoded, so
  undoing it costs nothing, and `Reset` is just both numbers back to zero.
- Covering the card at an angle is the whole of the arithmetic, and it is in
  `panelImageMetrics()` with the pan limits so the two cannot disagree. A
  rotated image covers the card when the UNROTATED image covers the card
  turned the other way, so the card is measured along the IMAGE's own axes --
  `bboxW|cos| + bboxH|sin|` across and its mirror down -- and the cover scale
  comes off that rather than off the card. The pan is clamped along those
  same axes and turned back, NOT clamped in the card's: a rotated image does
  not fill its own bounding box, so a limit measured in card axes would let a
  corner off the edge of the photograph. The suite drags the pan far past the
  edge at six angles and samples eight points for the card's own blue.
- At zero rotation every one of those expressions evaluates to the one it
  replaced -- `cos 0` and `sin 0` are exact, so there is no ulp to drift --
  and `drawPanelImage()` keeps the untransformed call for that case. That is
  what leaves an upright card identical, its recorded hash included.
- Rotation is the CARD's, not the page's: it rides in `getState()` and in
  `signature()`, so it survives switching cards in the workspace, lands in
  the thumbnail and the export, and a turn commits a provisional card the way
  any other edit does. Only the photograph turns -- the headline boxes, the
  rating and the corner are drawn after it, and the suite checks
  the corner's coral pixel count is identical before and after a quarter
  turn.
- `card-core.js` is the machinery BOTH Food cards are built on, and it was
  extracted rather than copied: the Recipe card needs the same corner, and a
  second one is the thing the brief forbids. It holds the canvas constants,
  the capability probe with `setStyle` / `measureLine` / `faceBand` /
  `lineInk` / `metrics`, the greedy `wrap`, the corner in full and the
  quality-1 export; `FoodCore.create(ctx)` binds the measuring to one canvas
  and the geometry sits on `FoodCore` itself. It knows nothing about either
  layout, which is the line: boxes, stars and ingredient rows belong
  to a card. The headline card's default canvas hashes **3944407463** and
  `tests/food-card.js` asserts it.
- TWO deliberate design changes have moved that number, and each was
  re-recorded in the commit that moved it — the file and the test must
  agree, and which is right matters more than making the test pass:
  **3020349958** while the corner was top-right, held since before
  `card-core.js` was extracted out of `app.js`; **3769329051** once the
  corner moved to the top-left, where the COMPOSITION did not move at all
  (the default card is centre-aligned and placed Bottom, nowhere near the
  corner, so only the triangle's own pixels changed sides); and
  **3944407463** once the swipe arrow was removed, which DID move the
  composition, by exactly what the arrow occupied. Any later change meant
  to preserve the design must leave `3944407463` byte-identical.

## The Cooking Club workspace

- The rail is `assets/carousel.js`, SHARED with the Carousel Builder rather
  than copied. It was the Builder's own file until Cooking Club needed the
  same workspace; everything specific to one card engine became an option --
  the styles, the `signature()` that decides "the user started working on
  this card", the blank template, the thumbnail's backdrop and the element
  ids -- and `window.Carousel.create(opts)` returns what used to be assigned
  to `window.__carousel`. `social-card/carousel.js` is now a short adapter
  passing the Social Card's own values, so that workspace is unchanged; its
  CSS moved to `assets/carousel.css` the same way, and
  `tests/card-invariants.js` is what says the move cost it nothing.
- Duplicate and reorder are OPT-IN, through `features: { duplicate, reorder }`,
  and Cooking Club is the only caller that asks for them. The Builder shipped
  without them and was not to change, so its rail renders neither. Do not
  turn them on there without being asked: `tests/cooking-club.js` loads both
  pages and checks that one has the controls and the other does not.
- A duplicate is INDEPENDENT of its original in everything but the decoded
  image. `cloneState()` deep-copies plain objects and arrays, so panning one
  card's photo or editing its rows cannot reach the other, and shares an
  Image or a canvas by reference, because re-decoding a photograph to
  duplicate a card would cost a second decode for identical pixels.
- Reordering moves a card in the list and nothing else: the selection follows
  the card rather than the slot, and the engine is never reloaded, so edits
  newer than the last snapshot survive being moved up the rail.
- `social-templates/food/` is the workspace now, and `app.js` is ONE ENGINE
  with two layouts behind `cardStyle` -- the same shape the Social Card uses
  for its three. `render()` dispatches, and `getState()` / `setState()` /
  `blankDoc()` / `signature()` cover both, with the recipe's half delegated
  to `recipe.js`, which is the only file that knows what a recipe holds.
  `blankDoc()` is built from a snapshot of the start-up document, so the
  workspace never enumerates the fields it copies -- that list is exactly
  what goes stale when a field is added. The headline card's canvas still
  hashes its recorded number inside the workspace, which is what says the
  merge did not move it.
- `recipe.html` is a redirect. The Recipe card is a style of the workspace,
  not a page, because a project holds Headline and Recipe cards together.

## The Recipe card

- Measured off the supplied 1200x1500 mockup: ink (54,58,67), the Charcoal
  already here; rules 3px; quantities on the content margin with the
  descriptions in a column beside them, the wrapped line aligned to the
  description. The type scale was SOLVED, not eyeballed -- the ink width of
  the mockup's own strings against the real face: title Black 900 at **90**
  (459 against 460), section heading Bold 700 at **52** (395/396, 588/586,
  174/173), ingredient Regular 400 at **38** (337/338, 401/403), quantity the
  same at Bold. Three independent headings landing on 52 and three rows on 38
  is what makes it firm. The title's 90 Black is the headline card's own
  headline spec, which is why the two read as a set.
- The margins are NOT the mockup's 240. The brief asked the card to use the
  canvas better and to follow the Social templates' own safe margins rather
  than invent one, so the measure is the **1000px box inset 100 each side**
  that the Carousel's Text card sets copy in. That is what buys the
  two-column layout its width: 460 a column against the 336 a 720 measure
  gave.
- The card has no design controls and must not be given any back: the title,
  the sections and rows, and One column or Two. The background, all three
  type sizes, the spacing, the dividers and the bulk-paste parser were all
  removed by request -- these are the template's decisions, not the writer's.
- **The self-hosted face has three fraction glyphs, not nine.** Rendered
  against a forced fallback, `SourceSans3-Variable-latin.woff2` carries
  ½ ¼ ¾ (and – — • … ° and the fraction slash ⁄) but NOT ⅓ ⅔ ⅛ ⅜ ⅝ ⅞, which
  fall back to another font and export off-brand type -- the thing
  self-hosting exists to prevent. So a fraction is BUILT from the face's own
  digits and U+2044.
- There are TWO FORMS of fraction, and the distinction is the brief's. A
  STANDALONE fraction is set ON THE LINE AT FULL SIZE -- `1/2`, `3/4`, `2/3`
  -- so its numerals are the same type, the same weight and the same baseline
  as a whole number beside it: measured, its first numeral inks 24px against
  a digit's 24px, with both feet 1px above the baseline. A fraction in a
  MIXED number is a modifier on the integer beside it and stays stacked, at
  `SUP` 0.55 of the row, RAISED by `capAsc(size) - capAsc(size x SUP)` so its
  top meets the full cap and its foot sits 12px clear of the baseline -- a
  superscript, which is the word the brief uses.
- A stacked fraction CANNOT carry numerals the size of a whole number, and
  that is why the standalone form changed rather than being enlarged. The
  stacked `½` this card drew before was pixel-identical to the face's own
  designed glyph -- width 30, ink 26..0 against a digit's 25..0 -- and its
  numerals were still 27px where a whole number is 38. There was nothing to
  fix in it; the form itself was the problem.
- Only the MIXED form is composed now, so the missing-glyph note still
  governs it: `⅔` is built from digits and U+2044 because the subset has no
  glyph for it. The standalone form has no such hazard at all -- `⅓` draws as
  `1/3` out of digits and an ordinary slash, which the subset certainly
  carries.
- A standalone fraction is about 53px wide against a digit's 20, so the
  DERIVED measurement column grows with it and the descriptions shift right
  about 11px on a card that holds one. That follows from the number
  formatting; it is not a spacing change.
- The quantity column is DERIVED once per card from the widest quantity on
  it, plus a 0.5em gutter, floored at 1.1em, so every description starts at
  the same x and a wrapped line starts there too.
- Display type is aligned by its INK and the body by its PEN. At 90px the `I`
  of "Ingredients" carries a 7px left side bearing, so a pen on the margin
  indents the title against the list; `optical()` takes that off for the
  title and the section headings. The descriptions keep one pen, because
  aligning a column of body copy letter by letter would rag it and because
  one pen is exactly what "every description starts at the same horizontal
  position" means.
- Fitting is TWO MOVES in order, and the spacing never compresses. First the
  block RISES -- the content uses the height the card already has, by exactly
  as much as it needs. Only then does the ingredient size step down, ONE
  PIXEL at a time, to a floor of 30, and it climbs straight back when content
  is removed. The title and the headings never move: the hierarchy is not
  what gives.
- The rise stops at the CORNER, not at the page's top margin, and that is the
  price of putting the corner where this card starts its copy. The corner is
  top-left and the recipe sets its title and its quantities on the 100px left
  margin, so a block that climbed to the old `TOP_MIN` of 100 would print the
  title on the coral. `TOP_CEIL` is the lowest ink top that clears the
  diagonal, found with the SAME `hitsCorner()` every other card keeps out
  with rather than written out as arithmetic again, testing the title's box
  grown by `CORNER_CLEAR` on both axes -- which gives the copy the same air
  off the diagonal that the lockup itself keeps, k on each axis being
  k x sqrt(2) perpendicular. It came to 291 at a 351 corner and is **330** at
  the 390 one the Instagram grid fix gave it.
  330 is BELOW the mockup's 300, so the ceiling now sets the default card's
  framing as well as limiting its rise, and `TOP_START` — `max(TOP_DEFAULT,
  TOP_CEIL)` — says so in one place rather than leaving it to
  `clamp(v, 330, 300)`, which returns the right number only because
  `Math.max` runs last. The default card therefore starts 30px lower than the
  mockup, which is the real cost of the bigger corner and is recorded rather
  than hidden; the CAPACITY is all but unchanged. Measured, one column of
  plain rows: 20 ingredients still set at 38px, 22 at 34 where they were 35,
  24 at 31 as before, 25 at the floor of 30, and the overflow onto a second
  card still begins at 26.
- Past the floor the card warns and the overflow CONTINUES ONTO A NEW CARD
  through the workspace -- `spill()` takes the rows that do not fit off this
  card and the adapter adds a Recipe card beside it holding them. There is no
  pager of its own; a recipe that needs two cards is two cards in the
  carousel, which is what the writer would do by hand.
- A divider separates two groups the reader can SEE, so one is drawn only
  between sections where at least one side has a heading, never after the
  last, and never at the top of a column. A recipe with no headings is one
  continuous list.
- Two columns is a control and never automatic. The gutter is 80 -- about
  twice the ingredient size -- which is what keeps a heading in one column
  from reading as part of the next. Balance is by RENDERED HEIGHT and not by
  count: the column carrying a section heading takes fewer ingredients to
  reach the same depth, so 5 against 7 is balanced and 6 against 6 would not
  be. If balancing leaves anything over, the greedy fill is taken instead.
- The Recipe card is edited in the PANEL, not on the canvas. Structured rows
  with add, delete and reorder are a form, and the headline card's
  overlay/caret machinery maps one block, not forty fields. Free text still
  goes through `smart-punctuation.js` on blur, as the standard requires, and
  the description fields carry the browser's own spellcheck; the toolbox
  proofreader is wired to contenteditable overlays and is not on this card.
  `1/2` typed into a quantity is set as ½ and `1 1/2` as 1½ -- the same
  measurement in the glyph the design uses, and the field stays editable.
- THE TITLE WRAPS. It was one `fillText` at a measured x with the measure
  never consulted, so a long one ran straight off the right edge of the
  card -- the fault the brief's screenshot showed. It is wrapped by the
  same greedy `core.wrap` every other card in this engine uses, at the
  card's own 1000px measure, with `optical()` applied PER LINE because each
  line's first glyph has its own side bearing. `TITLE_LEAD` is **0.95**,
  which is not a new number: `cover.js` already sets it for display type of
  exactly this spec, Black 900 at 90 with a floor, so the two cards set a
  wrapped display headline the same way. `titleFor(size)` returns the lines
  and the height they reserve, and because the rise is already
  `clamp(FLOOR - used - block, TOP_CEIL, TOP_DEFAULT)`, a two- or
  three-line title pushes the list down and the block climbs toward the
  corner's ceiling by itself -- no new geometry, and `TOP_CEIL` still keeps
  the title's ink off the coral diagonal.
- The title has a LADDER, `TITLE_SIZES = [90, 82, 74]`, and the floor is
  what makes the hierarchy a rule rather than a hope: 74 is **1.42x** the
  headings' 52, so the title can never read as one of them. The ORDER is
  the brief's and it is the order this card already had: the title holds 90
  and wraps, the block rises, the ingredients step 38 to 30, and ONLY THEN
  does the title take a step and the whole sweep run again. Measured with a
  long title over a long list: 13 rows step the rows to 35 with the title
  still at 90, 15 move the title to 82, 18 to 74, and 22 spill onto a new
  card. The worst case costs 6.2ms a render against the ~37ms keystroke
  budget, so the three passes are affordable; the headings never move at
  all.
- Reordering is ONE GRIP, dragged or arrowed, where each row and each
  heading used to carry a pair of up/down buttons. Pointer events rather
  than HTML5 drag-and-drop, because `dragstart` does not fire on touch and
  it is the pattern the Carousel Builder already drags its bubbles and its
  image frames with; `touch-action: none` and a `preventDefault` on
  pointerdown are what keep a drag from putting the caret in the field
  beside it. The grip is a `<button>`, so Up/Down move the item from the
  keyboard -- the one thing the arrows did that a drag cannot, kept on the
  same control rather than as a second set of buttons, which is why the
  old pair could go. A row moves within ITS OWN section and a section among
  the sections, and in both cases it is the model object that moves, so the
  quantity cannot come away from its words and a heading cannot come away
  from its rows. `moveRow` / `moveSection` stay the one place either is
  reordered, which is what puts the new order into `getState()` and so into
  the save, the reload and the export.
- The insertion rule is positioned ABSOLUTELY, and that is load-bearing
  rather than tidy. As an ordinary child it added its own height and the
  list's 4px gap, so every row below it shifted 8px down the moment it
  appeared -- which moved the very midpoint the pointer was being judged
  against, and a drop within 8px of a boundary landed one place short.
  Measured, then fixed by taking it out of the flow: `.rx-rows` and
  `#sectionsEditor` are `position: relative` and the rule is absolute, so
  nothing moves but the rule.
## The Cover card

- THE GRID IS CALCULATED, NOT PLACED, and `cover.js` derives every edge from
  two numbers. `MARGIN = GUTTER = 30`, so the outer inset is one gutter and
  the whole composition reads as a single grid:
  `COL = (1200 - 2x30 - 2x30)/3 = 360` and `ROW = (1500 - 2x30 - 2x30)/3 = 460`.
  Across: `30 + 360 + 30 + 360 + 30 + 360 + 30 = 1200`. Down:
  `30 + 460 + 30 + 460 + 30 + 460 + 30 = 1500`. Every photo tile is
  **360x460** and the headline tile is **750x460** — two columns and the
  gutter between them, one row tall. All four numbers are integers, which is
  the point: the tiles come out of `colX()` and `rowY()` rather than being
  positioned one at a time, so nothing can drift between rows. The suite
  proves it off the CANVAS, scanning rows and columns for the runs the tiles
  make, not off the layout object.
- The supplied mockup is a rough one and is NOT followed on its geometry: it
  has no outer margin (its tiles run off the canvas), three different row
  heights, a headline tile wider than two columns, and a logo touching the
  headline under it. What IS taken from it is the composition, its
  empty-tile grey (189,189,189) and the order inside the tile: lockup,
  headline, date. (The mockup also carries a swipe arrow under the date; it
  went with every other Cooking Club arrow.)
- The lockup is `card-core.js`'s `drawLogo()` at `LOGO_W`/`LOGO_H`, the same
  180x163 the corner treatment draws, because "the same size as the other
  Cooking Club cards" should be a fact rather than a number copied into a
  second place. It is what makes the tile tight: 163 of the 460 row.
- The Cover keeps that lockup CENTRED IN ITS TILE and did not follow the
  corner to the top-left, which was asked for in those terms. This card has
  no corner treatment: the coral tile is its branding block, the mockup
  composes it lockup-headline-date down the middle, and a lockup
  pushed into the tile's top-left would break that stack to match a device
  this card does not have. The SIZE is the thing that had to be consistent,
  and it already is -- one `drawLogo()`, one pair of numbers, asserted by
  `tests/cover-card.js` against `LOGO_W`.
- The headline is BALANCED, not greedy. Greedy wrapping puts "What To Cook
  Next" on one line and "Week" alone under it; the breaks are chosen instead
  by a small DP over the words — the same number of lines greedy would use,
  minimising the sum of squared slack — which gives "What To Cook" / "Next
  Week", the break the mockup itself makes. The other layouts keep greedy
  wrapping, because their copy is typed on a caret-mapped overlay and this
  is entered in a panel.
- Leading is 0.95 for display type at this size (the mockup's own is 0.89),
  and the sweep steps the headline 90 down to the Social floor of 65 and no
  further. One, two and now THREE line headlines fit -- the third used to
  need the arrow hidden, and removing the arrow is what gave it the room
  (66px with a date, 83 without). Past that the headline loses WHOLE LINES
  and reports how many -- clipping through the middle of a row of letters
  looks like a bug, where a missing line with a warning reads as a
  decision, which is the answer the Text card already gives. A four-line
  one is still 8px over even with the date cleared, so the warning offers
  shortening and nothing else.
- The headline is clipped to its OWN AREA rather than to the tile, so an
  over-long one can never reach the lockup above it or the date below. The
  brief asks for no overlap; this is what guarantees it in the one case the
  warning is about.
- Seven photo panels, each the headline card's panel: `{ img,
  scaleMultiplier, panX, panY, quarter, fine }`, drawn by card-core's
  `drawPanelImage` with its own tile as the bbox, so cover, zoom, rotation
  and the pan limits are the same proven arithmetic. A drag on the card pans
  the tile UNDER THE POINTER, and the pan is a fraction of the tile rather
  than of the canvas.
- `tileAt()` is the ONE piece of geometry that answers "which tile is this
  point in", and both the pan hit test and the file drop read it:
  `panelAt()` is `tileAt()` plus "and that tile holds a photograph", which is
  the only difference between them — a drop may land on an empty tile, a pan
  may not. Written out twice they would eventually disagree about where a
  tile is.
- A photograph can be DROPPED, on its slot in the panel or straight onto its
  tile on the card, and the feedback for the second is PER TILE: a wash and a
  dashed edge on the one tile the file would land in, because the useful
  thing to say about a cover is WHICH of the seven. The headline card tints
  the whole canvas instead, which is right for a card with one photograph,
  and it is drawn in a branch `render()` returns before for a cover — so this
  is a second piece of drawing rather than a shared one. It is transient
  editing feedback, cleared on drop and on leave, and the suite checks it is
  gone afterwards.
- Every style calls `preventDefault()` on `dragover` AND on `drop`, whether
  it wants the file or not. Without it the browser handles the drop itself
  and navigates the page to the image, taking the workspace and every
  unsaved card with it. A recipe card has no photograph, so it takes no file
  — it used to take one into the headline layout's hidden photo, which was
  invisible and silent.
- A slot's preview is a small CANVAS drawn from the decoded photograph, not
  an `<img>` pointing at its source: `loadInto()` revokes the object URL as
  soon as the image has decoded, so a second element asking the browser for
  that URL would come back empty. Drawing the decoded bitmap needs no URL,
  and works the same for `setPhoto()`'s data URLs. The frame is the tile's
  own 360:460, and clicking it is the same as clicking the button beside it.
- The file input stays in the DOM, keeping its `#coverFileN` id, but it is
  visually hidden and a `<label>` is what is seen and clicked — native, and
  reachable from the keyboard. The label's words are the affordance: **Add
  photo** on an empty slot, **Replace** on a full one, because a photograph
  can be changed at any time. The input is cleared on every `change`, or
  choosing the SAME file again fires nothing at all, which is exactly the
  "replace it with that one after all" case.
- The lockups live in `assets/food/`: `source/` holds the three supplied
  PNGs untouched — coral #FF503C, white, and black #231F20, all 3854x3484
  RGBA — and `build-logos.py` pre-sizes each to 400 wide for drawing. Same
  lesson as `assets/logo-black.build.py`: drawing the full-size artwork into
  a 150px box every render is the 136ms mistake.

## Franchises — the Commercial Break card

- `social-templates/franchises/` is a WORKSPACE, not a brand, and the
  difference is the whole of why it cost so little. `brand.js` names a drawer
  and the one style the page offers and declares NO faces and NO palette, so
  every type and gradient expression in `app.js` evaluates to the literal it
  always did and `a14fcf56d18e9ea3`, `dadee5dc637029f2`, `3944407463` and the
  six default exports are byte-identical. Same technique as the brand record
  above and as `emFlags()` returning null: GUARD THE READER, never fork the
  file.
- THE WORKSPACE OPENS ON ITS FIRST STYLE. `cardStyle` is
  `BRAND.styles[0].key` or `'headline'`, which is not a convenience: a
  workspace whose list does not contain the headline card at all would
  otherwise show the Commercial Break panel over a headline card, which is
  exactly what it did until this was found on screen.
- The palette is the brief's four, measured rather than assumed: the ground
  is rgb(66,75,166) on BOTH examples, which is `#424ca7` exactly, with coral
  `#ff7059`, yellow `#ffe477` and cream `#fff4dd`. THE COLOURS ARE THE
  TEMPLATE'S AND NOT THE WRITER'S: a Background and a Headline box control
  shipped here and came out by request, because three approved combinations
  were to arrive as presets instead. THEY HAVE -- see the preset table
  below. There is still no free colour on this card: the headline box is
  `CB_WHITE` under every preset, the type's own colours were never offered,
  and `CB_CREAM` is still unused, kept for a fourth. The type's own colours were never offered: every
  reference sets a white eyebrow over a yellow title on coral, and charcoal
  on the headline box.
- Every number comes off the two supplied 1200x1500 examples, EX1 with an
  eyebrow and EX2 without, found by scanning each for runs of colour:

  | | EX1 | EX2 |
  |---|---|---|
  | photograph | x **98..1101**, y **278..1344** | identical |
  | coral box | x 65..925, y 190..**356** | x 65..925, y 190..**319** |
  | headline box | x 261..1169, y 1057..1380 | identical |

  The lockup inks x 98..408 y 82..146 (aspect 4.785 against the artwork's
  own 4.822, drawn 311 wide); the title's cap measures 58, which is 88px
  Black, and the eyebrow's ink 46, which is 50. Those are the brief's own
  sizes, confirmed rather than taken on trust.
- THREE APPROVED COMBINATIONS, and they are the SAME FOUR SWATCHES
  REARRANGED. Measured off the two supplied references -- scanning each for
  runs of colour gives `#ffe577`, `#fe7058` and `#424ba6`, which are the
  committed `#ffe477`, `#ff7059` and `#424ca7` after JPEG rounding -- and
  their geometry is identical to the pixel: the coloured box runs y190..356
  and the photograph starts at 278, exactly as the first reference does. So
  a preset is five colours and a lockup, and NEVER a layout.

  | preset | ground | box | eyebrow | title | lockup |
  |---|---|---|---|---|---|
  | **Blue** (the card as it was) | `#424ca7` | coral | white | yellow | the multi-colour mark |
  | **Yellow** | `#ffe477` | blue | white | coral | solid blue |
  | **Coral** | `#ff7059` | yellow | coral | blue | solid white |

  The headline box is white with charcoal type under every one. `CB_PRESETS`
  holds the records and `cbPreset()` is read by the five places a colour is
  read -- the ground fill, the box fill, the two `inkHex` values and
  `cbInks()` -- so there is no sixth place to keep in step. BLUE'S VALUES
  ARE THE LITERALS THE FILE ALREADY HELD and Blue is the default, which is
  what left the default card byte-identical when they arrived.
  They are a SELECTOR and never a picker: the free Background and Headline
  box controls that shipped here came out by request, and these are what
  replaced them. Named by the GROUND, which is what the thumbnail shows.
- THE LOCKUP IS THE ONE PART THAT CANNOT BE RECOLOURED IN CODE, because it
  is artwork -- so there is a FILE PER PRESET and `build-logo.py` writes all
  three from `source/`. The references show it flat (entirely blue on the
  yellow card, entirely white on the coral one) and the two files supplied
  for them are exactly that, one ink each: `#424ca7` and `#ffffff`, printed
  by the script so a resupplied asset can be rechecked. All three crop and
  resize to **622x129**, the same box, so `CB_LOGO_W` and `CB_LOGO_X/Y` are
  untouched. All three are fetched at boot -- swapping an `src` on a click
  would leave the mark missing for a frame on the first use of each colour,
  the same reason `logoImgs` holds both TODAY marks.
- A SERIES IS ONE COLOUR, so `blankDoc()` carries `cbColour` over from the
  live card. That is the ONE named exception to its rule of returning the
  start-up snapshot, and it is named here rather than left to be found:
  everything else about a new card still starts from the template.
  `cbColour` rides in `getState()` like any other field and had to join
  `signature()` in the workspace adapter, or choosing a preset on a
  provisional card would not commit it. A record saved before the presets
  existed carries none and falls back to Blue.
- TWO PIECES OF EDITING CHROME FOLLOW THE GROUND, both DERIVED with
  `memeBoxInk()` -- the existing "whichever of charcoal and white reads
  better on the fill the canvas actually paints" -- so a preset added later
  is answered without a list that can go stale. Neither reaches a file.
  The EMPTY WELL is a wash and a dashed edge at 0.08 and 0.45 alpha, and in
  white those are invisible on the Yellow preset: the well would read as
  nothing at all rather than as a place a photograph goes.
  The HOVER AND FOCUS RINGS are CSS and are the white set. Measured against
  each box, white reads 2.72 on Blue's coral, 7.44 on Yellow's blue and 1.26
  on Coral's yellow, against charcoal's 4.14, 1.52 and 8.92 -- so Yellow
  keeps white and the other two take `.on-light`, the charcoal set
  `#edCbHead` already carries on its white box. BLUE'S RINGS DO CHANGE, and
  that is a fix rather than drift: 2.72 is under the 3:1 minimum for
  non-text contrast, so the default card's own rings were already too faint.
  The caret, the placeholder and the selection were already covered, by
  `cbInks()`.
- `setState()` NEVER CAUGHT THE COMMERCIAL PANEL UP, which the presets would
  have inherited: its two checkboxes were left showing the PREVIOUS card's
  `shown`. One `syncCbControls()` call beside the meme card's own.
- THE COMPOSITION IS LAYERED OVER A FIXED PHOTOGRAPH, and the table is what
  says so: the picture's rect is IDENTICAL in both examples while the coral
  box is not, so the box hangs over the picture's top by 78px with an
  eyebrow and 41 without, and the headline box covers its foot and runs 36px
  past it. `drawCommercialPlate()` therefore paints photograph, coral box,
  headline box in that order and the frame is a constant.
  It was built the other way first -- the picture starting under the coral
  box and ending on 1380 -- which made the card read as three stacked bands
  and slid the frame whenever the eyebrow was switched off. Only the TOP,
  278, is a number of its own: the width is the card's existing 1000px
  measure and the foot is the headline box's own foot less its padding
  (1380 - 36).
- THE TWO BOXES GROW IN OPPOSITE DIRECTIONS, and that is the shape of
  `layoutCommercial()` rather than a pair of special cases. The coral box
  grows DOWNWARD from a fixed top at 190, so dropping the eyebrow shortens
  it from its FOOT and the title stays where it was -- measured, 201 to 133
  against the example's 130. The headline box grows UPWARD from a fixed foot
  at 1380, so a one-line and a four-line headline sit on the same line.
  FOUR LINES IS THE CEILING, the brief's own number: past it the copy is cut
  to four and `overflow` is flagged. Neither moves the photograph.
- BOTH BOXES FIT THEIR OWN LONGEST LINE, and the fixed widths above are
  CEILINGS rather than widths. That is measured rather than chosen: scanning
  each reference box for the ink inside it, EX1's headline box runs
  x 261..1169 and its LAST line inks to 1132 -- 37px of padding on the left
  and 37 on the right -- and its coral box runs 65..925 with the title
  inking to 888, 34 and 37. The shorter lines simply sit inside (87 and 63
  on the headline's first two lines, 417 on the eyebrow).
  So THE DESIGN'S ANSWER TO A SHORT LINE IS A NARROWER BOX, never bigger
  type. The card shipped with both boxes fixed, which left a gap on the
  right of every headline but the reference's own and made equal padding
  impossible on more than three sides. `cbWidest()` is the one measure and
  the wrapping MEASURE is untouched, so the box follows the type rather than
  the type following the box.
  The coral box takes the SAME pad on each side, the pen inset it already
  has (`CB_PEN - CB_BOX_X` = 35), and NOT `CB_BOX_RIGHT_PAD`: that 20
  governs the wrapping column rather than the box's edge, and measured,
  reusing it here put the title's ink 23 from the right against the
  reference's 37, where 35 lands it on 38. Measured on the rendered card
  afterwards: the headline's last line 45 and 35 against the reference's
  37/37, the title 41 and 30 against 34/37, and the reference's own coral
  box comes out at exactly its 860.
- THE TYPE IS ALIGNED BY ITS INK, NOT BY ITS PEN, which is the Recipe
  card's own rule applied to a card that was never given it -- *display type
  is aligned by its INK and body copy by its PEN*. A pen on the box edge
  puts each line's ink wherever that line's FIRST GLYPH carries its left
  side bearing, and those differ: measured here `W` 0, `C` 3, `p` 5, `O` 2,
  `D` 6. So one headline set its three lines at 301, 304 and 306, and the
  coral box's eyebrow and title at 102 and 106 beside a lockup that is
  ARTWORK and inks at 100. Three edges where there should be one, which is
  what two crops with guide lines on them showed.
  The correction folds into `hangShift()` rather than becoming a second
  mechanism, because that is already THE ONE PLACE a line's x is decided --
  `drawLine()`, the proofreader's `textBoxes()` and the meme strips all read
  it, and all three must agree. `opticalLeft()` is `recipe.js`'s `optical()`
  and the gate is `st.inkLeft`, which only the three Commercial Break style
  boxes set, so for every other style the expression is the one it replaced
  and the recorded hashes are untouched.
  `cbWidest()` measures the occupied span, `advance - bearing`, or the right
  pad would grow by up to 6px and the equal padding would go again; and the
  overlay's `text-indent` carries the same shift. CSS indents the FIRST line
  only, so the lines under it drift by the SPREAD of the bearings --
  measured 0, 3 and 5px at 88px type, where a character is about 40 wide,
  which is inside the "within a character" standard and smaller than the
  12px vertical drift the Food card already accepts. Hit-tested, not
  assumed. Measured off the rendered canvas afterwards: lockup, eyebrow and
  title all ink at 100, and the headline's lines at 302, 301, 301.
- THE HEADLINE IS BALANCED, NOT MERELY WRAPPED. Greedy wrapping packs each
  line to the measure and strands what is left, which reads as a ragged
  setting and, at worst, a last line carrying one word.
  `cbBalance()` is the COVER CARD'S rule ported with its reasoning: a small
  DP over the engine's own break opportunities choosing, among the ways to
  set the copy in the number of lines greedy already needs, the one that
  minimises the sum of the squared slack.
  THAT IS LEGAL HERE AND WAS REJECTED ON THE TODAY HEADLINE CARD, and the
  difference is worth keeping straight rather than reading as a reversal:
  that card is centred display type over a photograph, where a descending
  rag IS the design and minimising variance measured as a zigzag. This one
  is set left inside a box of its own, where a short line is simply white
  space. The TODAY card's gated `polishLines()` is untouched.
  Two things are folded into the cost that the Cover card has no need of.
  The ARROW's room comes off the LAST line's measure inside the DP, so the
  break that makes room for it is chosen with the rest rather than pushed
  for afterwards; `cbArrowRoom()` survives only as the fallback for a greedy
  result the DP could not improve. And a line ending on a function word is
  charged `CB_PHRASE_FRAC` 0.18 of the measure, squared, using the
  `PHRASE_WORDS` list the editorial pass already keeps -- "no awkward
  breaks" is an editorial fault, not a geometric one. It is a TIEBREAKER and
  measurably so: across a ten-headline corpus it changes no decision at
  0.18, 0.26 or 0.34, and the one case it does answer is "Here is the story
  of / the song and the / band behind it" becoming "Here is the story / of
  the song and the / ...". Where geometry disagrees, geometry wins -- "Meet
  the cast of the / brand new season" keeps its `the`, because the
  alternative does not fit.
- THE LADDER IS BOUNDED AND DOES NOT CHASE FILL: **88, 86, 84, 82, 80, 78**,
  ten points at the most, which is what the type may lose. It shipped as a
  fill ladder down to 72 and was reined in by request -- "don't shrink the
  font just to fit a particular line", "avoid forcing the headline to fill
  every inch of the box" -- and once the box fits its own longest line
  filling is not a goal anyway: a short line makes a NARROWER BOX, not white
  space.
  So `cbEven()` replaced `cbFill()`: the shortest line against the LONGEST,
  not against the measure, which is the repository's own `TYPESET.evenFloor`
  idea as a number rather than a gate. Two things justify a step and nothing
  else does -- a FIFTH LINE, which the card cannot show, and a ragged
  setting a smaller size measurably evens out. `CB_HEAD_EVEN` 0.90 only
  decides whether to LOOK; `CB_HEAD_EVEN_GAIN` 0.08 is what does the work,
  so a step is never spent on a rounding difference.
  Measured over the ten-headline corpus, the best evenness any size can
  reach EQUALS 88's on eight of them, so eight stay at 88 whatever the
  threshold is. The two that can be improved are improved by REDUCING A
  LINE, which is the only honest reason to spend size: "Who would you cast
  as the lead in a remake" 0.88 -> 0.98 at 82 (three lines to two) and "What
  was the hardest scene to shoot and why do you think that was" 0.65 -> 0.92
  at 78 (four to three). Copy that overruns four lines at 88 steps down only
  as far as it must ("What is your favourite thing about working on this
  show every single day" to 86), and copy that fits at no size keeps 88 and
  warns.
  THE DEFAULT CARD IS 0.96 AT 88 and keeps the reference's own three lines.
  Its canvas hashes `c2fa0c9799848332` and its export `275844263992ebdb`,
  RE-RECORDED FOUR TIMES and every one of them deliberate: when the boxes
  were fitted -- the reference copy's headline box came to 901 against the
  fixed 908 it had been drawn at; when the type was aligned by its ink,
  which moves each line by its own first glyph's bearing; and when the
  template's leftover test copy was replaced with the brief's own
  descriptive strings, which is what this pair is.
  `62de9472d21943e4` / `d8cabae38f37a502` were the fixed-width pair,
  `fdfdd09a7aca083e` / `d78d2ab596d9bf73` the pen-aligned one and
  `ef17d37029fa3c40` / `78b6084204a6116b` the one before the copy changed,
  and `7f75c34a58f92c43` / `491847ed0895f064` the one before the card took
  the TODAY templates' letter and word spacing -- see the spacing note
  below, which is the fourth and is what this pair is:
  `c2fa0c9799848332` / `275844263992ebdb`.
  It costs 0.2 to 1.3ms a layout against a ~37ms keystroke budget, and the
  caret still lands on each line's first character -- hit-tested, because
  the overlay is given the canvas's own breaks. The hard floor below left
  both hashes byte-identical, which is what says the arrow's new place in
  the ladder did not move the reference card; measured with one probe before
  and after, the layout costs the same within noise.
- THE SPACING IS THE TODAY TEMPLATES', AND THAT OVERRIDES THE REFERENCES.
  Set beside a TODAY headline card, this card read as different typography,
  and the weight was never why: both are Source Sans 3 BLACK 900. The two
  spacing controls were. This card shipped at `tracking: 0` with a null
  `wordSpace` -- the face's own -- which is exactly what reproduced the
  supplied examples, EX1's title inking 789px where the engine drew 789. It
  was asked to match the TODAY templates anyway, so the templates read as
  one family, and that is a DESIGN DECISION TAKEN OVER THE REFERENCE MATCH
  rather than a correction of a fault. The title and the headline take the
  TODAY HEADLINE's pair (`tracking: 0.01`, `wordSpace: 0.210`) and the
  eyebrow the TODAY EYEBROW's (0.04 / 0.240).
  MEASURED, because the arithmetic is not what it looks like: `wordSpace` is
  the TOTAL advance of a space in em and NOT an increment (the note at the
  head of the file says so), and Source Sans 3 Black measures its own space
  at exactly 0.200em -- so the TODAY headline's 0.210 is only +0.88px at
  88px. THE LETTER SPACING IS THE BIGGER HALF: 0.01em is +0.88px between
  every pair at 88, and the eyebrow's 0.04em is +2.00px at 50, which is what
  the eye reads first.
  CASE IS NOT MATCHED. The TODAY eyebrow is uppercased (`app.js` and
  `#edEyebrow` in the stylesheet); both Commercial Break references set
  theirs in sentence case and it stays that way. Matching spacing is not
  matching case, and the second was not asked for.
  NOTHING ELSE NEEDED EDITING, which is worth knowing: `placeEditable()`
  derives the overlay's `letterSpacing` and `wordSpacing` from the same block
  style, so the caret followed the canvas for free -- hit-tested at 0/0 on
  every line of all three blocks.
  THE DEFAULT CARD'S COMPOSITION DID NOT MOVE, which is what says this was
  spacing and nothing else: the headline still sets in the SAME three lines
  at 88px, the name on one line at 88, the eyebrow on one at 50, and nothing
  overflows. Only the two boxes widened, each fitting its own longest line --
  coral 844 to 860, headline 867 to 884. The coral box landing on 860 is
  arithmetic rather than its ceiling: the title inks 787px with 35 and 38 of
  padding, which is the references' own 34/37.
  WHAT IT COST, measured over the ten-headline corpus and recorded because it
  is a real loss: nothing that fitted before overflows now, but wider lines
  need more room, so a headline the bounded ladder could once improve it now
  cannot. "What was the hardest scene to shoot and why do you think that was"
  was set at 78px in three even lines; at this spacing it sets FOUR lines at
  every size in the ladder -- 0.651 at 88 rising only to 0.662 at 82, a best
  available gain of +0.010 against the 0.08 a step has to earn -- so 88
  stands. Read off the ladder itself rather than inferred: `cbLadder()` is a
  read-only probe on the test API that returns the candidate per size, so the
  suite can check the ladder's REASONING and not only its outcome.
  THREE LINES WOULD TAKE ABOUT 76px and the floor is 78 BY REQUEST, which is
  the whole of why the step is not taken; the ten points are the approved
  limit and the ladder is obeying it. Asked whether to move the floor for
  this case, the answer was to keep 78.
  AND THE BALANCER IS NOT AT FAULT EITHER, which was checked rather than
  assumed: enumerating every legal four-line split with the engine's own
  measurer, the evenest reachable is 0.651 -- exactly what `cbBalance()`
  chose -- so `CB_PHRASE_FRAC` costs nothing here and there is no free
  improvement to be had inside the floor. The setting is less even than it
  was, and that is the price of the wider spacing rather than a bug to chase.
  `tests/franchises.js` swapped its worked example to "Who would you cast as
  the lead in a remake", which still steps -- three lines at 0.880 from 88
  down to 82, then two at 0.984 from 80, a gain of +0.104 -- so the rule is
  still pinned by a case that exercises it, and the hardest-scene copy is
  pinned beside it as a case the ladder DECLINES.
  AND THE CARD NO LONGER REPRODUCES THE EXAMPLES' OWN SETTING. The
  reference copy sets in FOUR lines at 88 where it set in three. That
  assertion is kept in the suite rather than deleted, re-pointed at what the
  card now draws and saying why, so the cost stays visible to whoever reads
  it next.
- THE BOX IS A HARD FLOOR AND AN EDIT THAT OVERRUNS IT IS REFUSED. The card
  used to warn and go on taking copy, so a writer could type past four lines
  and watch the arrow be drawn OUTSIDE the white box -- which is what a
  screenshot showed. It joins the mechanism the text card's floor above the
  lockup and the meme card's five captions already use rather than growing
  one of its own: `guardedStyle()` gained `isCommercial()` and
  `guardedBlocks()` its three blocks, and `rememberText()` / `refuseEdit()`,
  the one `input` listener that every paste and every Enter dispatches
  through, and `textGood = null` on `setCardStyle()` and `setState()` were
  already generic. Deleting can only shorten, so it always passes and the
  writer can always edit their way back out; a card LOADED past the limit is
  not an edit and is not refused, which is the rule `tests/card-text.js`
  already records.
  `refusedCause` is the one thing the mechanism did not already have: the
  text and meme cards have ONE fault and `textRefused` says it, where this
  card has three, so the cause is read off the layout that was REFUSED --
  before the repaint that puts the fitting one back makes `lastLayout` the
  other one.
- THE ARROW IS WHAT CAN OVERRUN, and `cbOverBox()` is the one test for it:
  `CB_HEAD_W - CB_HEAD_PAD * 2` IS the wrapping measure, so "the content
  needs a box wider than the ceiling" is exactly the condition under which
  `Math.min(CB_HEAD_W, ...)` caps the box and draws the content outside it.
  The flag is tied to the visible fault rather than approximating it. The
  TYPE alone cannot reach it -- `wrap()` breaks inside an over-long word, so
  no line is ever wider than the measure -- but the arrow reserves 0.86em on
  the last line and `cbArrowRoom()` cannot push a word down to make room once
  the copy is already at four lines.
  So "does the arrow fit the last line" joins "is it within four lines" in
  the LADDER's own test, as part of FITTING. That is not the filling the card
  is asked not to chase: `cbEven()`, `CB_HEAD_EVEN` and `CB_HEAD_EVEN_GAIN`
  are untouched. Measured over the ten-headline corpus, not one size, line
  count or box width moved -- the ladder's ten points absorb the mark every
  time -- which is also why the ARROW'S OWN CHECKBOX IS NOT REFUSED: no copy
  exists that fits with the arrow off and does not fit with it on, so that
  would be a branch nothing can reach and nothing can test.
  And where the arrow still has nowhere to go, on a card LOADED past four
  lines, it is HELD rather than drawn outside the box -- the picture's own
  rule. Measured, that is what takes the over-long card's box from the capped
  908 back to 883.
- THE WARNING SAYS `Shorten headline.`, AND NOT "or turn the arrow off",
  which it did for an afternoon and which is NOT TRUE: measured, copy that is
  over with the arrow on is over with it off as well, so the clause sent the
  writer to a control that could not help. The held arrow is a consequence of
  the copy and not a second remedy, so it is a sentence in the `title`. The
  top box's own fault says `Shorten title.`, because that is the block the
  writer can do something about -- see below.
- THE TOP BOX IS GUARDED IN THE OTHER DIRECTION. It grows DOWNWARD from a
  fixed top at 190 and had NO limit at all, so a long title walked it down
  the card and through the headline box unwarned. One test covers both
  directions, because the headline box grows UPWARD from a fixed foot and the
  pair is what must not collide. It names the TITLE because the headline box
  cannot be the cause: four lines is its ceiling, so its top never falls
  below the four-line position, and a collision means the coral box has come
  down past that.
  The floor is GENEROUS and that is stated rather than hidden -- measured, it
  takes about five lines of title, and the composition is already spoiled at
  three. There is no reference for a tighter limit on the coral box and
  inventing one would refuse copy the design allows, so the structural
  collision is the limit, the same shape as the text card's `logoGuard()`.
- THE TEMPLATE'S COPY IS THE BRIEF'S, verbatim: `Eyebrow text goes here`,
  `First and Last Name`, `Your headline goes here and can extend up to four
  lines`. What it replaced was leftover test copy -- a misspelled name and a
  run of TKs -- which is why `ef17d37029fa3c40` / `78b6084204a6116b` were
  RE-RECORDED a third time. The DESIGN did not move with them, and the suite
  is what says so: it now LOADS the examples' own copy before asserting the
  examples' own numbers (the three lines at 88, the coral box's 860) rather
  than assuming the template still carries them.
- ENTER IS A MANUAL LINE BREAK, and what it took was a MODEL rather than an
  attribute. It shipped as one line -- the three blocks declare
  `data-breaks` and `inlineParas()` kept the newline instead of its
  `replace(/\n/g, ' ')` -- and that was a REGRESSION, recorded here because
  it is the worked example of the rule at the top of this file.
  `syncEditableBreaks()` writes the canvas's chosen SOFT breaks into the
  overlay as real newline characters, so with that branch in place the next
  read of the block handed the engine the canvas's own breaks as if the
  writer had typed them. They FROZE: each further word could only extend the
  last frozen piece, which is why a headline typed word by word came out
  `This looks / wonky because / now it goes / to the next line and it` at
  78px where the same copy LOADED set in three even lines at 82. The frozen
  rag then read as ragged to `cbEven()`, so the ladder spent all ten of its
  points on a fault that was not real.
  So `inlineParas()` IS WHAT IT ALWAYS WAS -- every newline collapses to a
  space, for every block, which is also what keeps the recorded hashes
  byte-identical -- and the breaks live in the CLEAN TEXT MODEL, ported from
  the Food engine's `card-core.js` with its reasoning. `clean` holds the
  writer's characters with hard breaks as LF and NO soft breaks in it at
  all; `display` is the overlay's own text, the same string with the
  canvas's soft breaks swapped in, which is LENGTH-PRESERVING and so keeps
  every caret offset 1:1. `breakModels` is a Map keyed by the editable,
  `syncBreakModel()` recovers each edit by prefix/suffix splice, and
  `syncEditableBreaks()` refreshes `display` at the one place a soft break
  is ever written. `blockRich()` hands the LAYOUT the clean string -- the
  two are the same length, so the per-character emphasis flags map 1:1 --
  and `cleanHTML()` is what `getState()` stores, so a saved card carries the
  writer's breaks and never the canvas's. A wholesale rewrite (`setState()`,
  the blur tidy, the proofreader's Accept) reseeds the pair.
  THE NOTE THAT USED TO STAND HERE SAID NO MODEL WAS NEEDED, because
  `syncEditableBreaks()` is length-preserving and leaves a matching index
  alone. That is true and is not the point: the two engines' overlays differ
  in whether a newline can be HELD, not in whether it can be READ, and the
  character the canvas wrote is indistinguishable from the character the
  writer typed. Do not reach for the attribute branch again.
  EVERYTHING ELSE IS THE TODAY CARDS' OWN MACHINERY, which is what the
  brief asked for: `insertBreak()` already writes a literal `\n` TEXT NODE
  (not `execCommand`, which writes two at a paragraph's end), and
  `sanitiseRich()` skips text nodes outright, so the character survives
  every keystroke.
  `cbBalanceHard()` / `cbWrapHard()` split on the break FIRST and wrap each
  piece on its own, which is `wrapBalanced()`'s shape in the Food engine's
  `card-core.js` ported with its reasoning: a hard break is never moved, and
  splitting first is also what keeps the newline out of `breakOps()`, whose
  `/\s/` matches it and would otherwise treat the writer's break as an
  ordinary opportunity. The arrow's shortened measure belongs to the LAST
  line of the LAST piece and nowhere else.
- A SAVED CARD FROM THE BROKEN BUILD IS CORRECTED ONCE. Those records hold
  the frozen breaks in their own stored text, so the fix alone would leave
  them reading as deliberate. `cbFixLegacyBreaks()` runs in `setState()` on
  a commercial card whose record carries no `cbBreaksFixed`, collapses `\n`
  to a space in the three blocks, keeps the originals in `cbLegacyText` so
  the content is recoverable, and writes the marker -- which is what stops
  it running twice and what keeps a break typed TODAY, on a card that
  carries the marker, exactly where the writer put it. Words, punctuation
  and emphasis are untouched, and nothing but the commercial style is read.
  Measured: the frozen four lines come back as the three the copy actually
  wants at 82px, a second load changes nothing, and a deliberate break on a
  current card survives.
- ENTER ABSORBS THE SPACE AND BACKSPACE PUTS IT BACK, so the two are exact
  inverses -- the Food card's rule, for its measured reason: the white box
  is sized to the line's ADVANCE, so a trailing space would draw a box wider
  than the ink in it. Without the second half, deleting a break ran the two
  words together (`goeshere`).
  WHICH BREAK IT IS decides whether anything is put back, and the model is
  the only thing that can tell: over the WRITER'S break the space is
  restored, over one the CANVAS chose the model already holds a space there
  and `eatSpaceBack()` would write a second, so Backspace is left to the
  browser and simply deletes it. The test is `m.clean[at - 1] === '\n'`.
  The guard in front of Enter is the text card's: nothing to break at the
  start of the block or beside a break already there, which keeps an empty
  line off the card however hard the key is hit.
  ONE TRAILING BREAK IS DROPPED by the layout, because under `pre-wrap` a
  break at the very END of a block renders no line at all -- measured in
  this repository already, `"a\n"` is one line box and `"a\n\n"` is two,
  and `insertBreak()` writes the second deliberately so the caret has a line
  to sit on. The overlay is therefore a character longer than the lines, so
  the blocks hand `syncEditableBreaks()` a `want` string with the break put
  back; without it the length test would refuse every rewrap from then on
  and the caret would drift.
  Measured after: the caret lands on each line's first character across a
  manual break (`0/0 19/19 24/24 39/39`), the break survives the next edit
  rather than being rebalanced away, and all five entry routes -- character
  by character, word by word, pasted, loaded and saved-then-reopened --
  give the same lines, the same size and the same box.
- A PASTE CARRIES BREAKS TOO, and it has to: the invariant above is about
  how copy was ENTERED, and a paste is one of the five routes. The
  no-paragraph branch of the paste handler collapsed every newline to a
  space, so the same copy pasted set differently from the same copy typed --
  found by the suite, not on screen. A `data-breaks` block now keeps the
  paste's single newlines, collapsing runs of blank lines to one break
  because a block with no paragraphs has nothing a blank line could mean,
  and it goes in through `insertBreak()`, the same primitive the Enter key
  uses, so the break and the space it stands in for are handled in one
  place. Every other block evaluates the branch it always did.
- RE-MEASURED AFTER THE FIX, over the ten-headline corpus, each headline
  typed one word at a time AND loaded: NINE of the ten give the same size,
  the same line count, the same box and the same lines by both routes, and
  the tenth is the one that cannot fit at all -- where the typed card holds
  what the floor accepted (`broadcast your years the show` refused, the rest
  set in four lines) and the loaded one is clipped and warns, which is the
  two documented rules rather than a divergence. Worth knowing, because it
  looks odd and is correct: a word the floor refuses does not block a
  SHORTER word after it, since each edit is judged on its own.
  The corpus's typography after the spacing change, measured: 88px on SEVEN
  of the ten, 84 twice and 80 once -- three steps spent in all, never one
  below 78, one headline overflowing (the same one that always did) and no
  last line carrying a single word.
- AND THE SUITE HAD RECORDED THE FAULT. `tests/franchises.js` asserted the
  break's own line as `Your headline goes | here | ...`, which is the GREEDY
  setting -- what the frozen build produced, because the canvas's break after
  `goes` had become a second hard break. Balanced, which is what
  `cbBalanceHard()` does to each piece, it is `Your headline | goes here |
  ...`. The expectation was corrected and says so where it stands; a test
  that agrees with a bug is the one thing a test cannot be allowed to do.
- THE NAME SHRINKS BEFORE IT WRAPS, on the HEADLINE'S OWN bounded ladder --
  88 down to 78, ten points, the approved limit -- taking the largest size
  that sets it on ONE line. Measured: `Savannah Guthrie Jr` advances 811
  against the 805 measure at 88 and 793 at 86, so it steps once;
  `Christopher Montgomery` is 881 even at 78, so it keeps 88 and wraps,
  which is what the brief asks for. The name can never be set smaller than
  the headline's own floor, so the hierarchy holds, and the coral box stays
  near the depth the references measure for an ordinary name.
- THE CARD WAS NEVER PROOFREAD, and that is not a small omission:
  `headlineCard()` was `!isQuote() && !isText() && !isMeme()`, which a
  commercial card answers TRUE, so the proofreader attached to the HIDDEN
  TODAY eyebrow, headline and dek and never once to the three blocks on
  screen. `&& !isCommercial()` is the same fix the meme card already made.
  All three join the list as DISPLAY copy -- an eyebrow in title case, a
  name that is two proper nouns and a headline that is a question fragment
  would all be nagged at by the sentence-level rules.
- WHAT WAS ALREADY TRUE and was NOT rebuilt, because the brief asked for the
  TODAY functionality rather than a second copy of it: the face's own
  kerning (the SPACING was `tracking: 0` and a null `wordSpace` here and is
  the TODAY templates' now -- see the spacing note above, which replaced
  this file's instruction that it "must not be copied here"), the
  balanced breaks, the bounded ladder, the box fitting and its equal
  padding, the hard floor and its warning, and the smart-punctuation pass on
  blur. WIDOWS likewise: `cbEven()` already drives them out, measured over
  the ten-headline corpus and the brief's own one-to-four-line set, so no
  second mechanism was invented.
- THE PICTURE IS CROPPED IN PLACE and the frame never moves: a drag on the
  canvas inside it pans the photograph, the slider zooms, and Reset is the
  undo for both. Nothing new does that work -- `panBy()` is the meme panel's
  own call and clamps to the overflow of the bbox it is handed, so the
  picture cannot leave its frame by construction rather than by a check that
  could be forgotten. The one line of instruction in the toolbox sits under
  the zoom, because a drag on the canvas is the only control the card does
  not show.
- THE EDITING STATE HAS TO BE VISIBLE, and on this card none of it was.
  `syncInkVars()` covered the stage, the headline card's eyebrow and the
  five meme captions and NOT these three blocks -- and a commercial card
  leaves `ink` at White, so the headline, charcoal on its WHITE box, had a
  white caret, a white placeholder, a white selection and white hover and
  focus rings. There was nothing at all to show where the writer was typing.
  It is the meme caption's recorded bug, on a card that was not covered.
  Each block now takes the colour the canvas ACTUALLY fills it with, from
  `CB_INKS` -- white eyebrow, yellow title, charcoal headline -- and the
  headline editable carries `.on-light`, which is `.meme-cap`'s charcoal
  selection and rings under a name any block on a light ground can take.
  Measured: the caret computes to rgb(54,59,67) where it was
  rgb(255,255,255), a click on the words activates that block, and the caret
  follows the pointer along the line.
- AN EMPTY BLOCK RESERVES ITS PLACEHOLDER'S LINES, and this layout was the
  one that did not. `placeEditable()` falls back to `H - 200` for a block
  with no baselines, so clearing the eyebrow's copy sent its editable to the
  FOOT of the card, where nothing could be typed back into it -- the rule
  the text card already records, found here the hard way.
- `CB_BOX_RIGHT_PAD` IS 20 AND THE MOCK'S 38 IS NOT A CONTRADICTION: padding
  here is on the ADVANCE and the mock measures INK. At 35 the title's own
  798.3 advance overflowed a 790 column and wrapped to two lines where the
  reference sets one. The symmetric `CB_PAD` is 36, taken from EX2; EX1's
  18/25 is read as a rough sketch's slip rather than a second specification.
- The arrow is a DRAWN PATH, which is this repository's standing rule for a
  mark (the Food card's star, the list's bullet) and here is also a fact
  about the subset: U+2192 is not in the committed face at all. It reserves
  room on the LAST LINE ONLY, where it is drawn -- taking the reserve off
  every line would re-break copy that has nothing to do with it.
- EDITING CHROME NEVER REACHES THE FILE. An empty well is a wash and a
  dashed edge, so it reads as a place a photograph goes rather than as a
  hole in the card -- the Cover card's answer for an empty tile -- and
  `drawCommercialPlate()` guards it on the `exporting` flag `exportData()`
  sets. `tests/franchises.js` samples the same pixel on screen and in the
  decoded JPG, which is what says the guard holds.
- `alignLeft()` gained `isCommercial() ||` and `gradientOn()` gained
  `&& !isCommercial()`: this card is left-set and carries no scrim, and
  guarding the readers rather than writing state means every other style
  evaluates the expression it always did.
- The panel is the toolbox's OWN FURNITURE -- `.image-rows` for the picture
  and `.toggle-row` for the pair of checkboxes -- and its groups are PLACED
  in the 24-column grid like every other: Show rides beside the shared
  Emphasis pair with a bare span and the photo takes the width under it. A
  group with no placement at all is auto-placed at order 0 in a single
  column and lands UNDER Emphasis, where the pointer cannot reach it:
  measured, the Arrow checkbox was unclickable until the rules were
  written.

## Franchises — the Commercial Break Quote card

- THERE ARE TWO COMMERCIAL BREAK CARD TYPES NOW: the one above is **Title**
  and this is **Quote**, the answer card that follows it in a carousel. Only
  the LABEL moved -- the keys are still `commercial` and `cbquote`, because a
  mechanical rename churns every file and buries the change that matters, the
  rule this repository follows everywhere. `brand.js` lists them in that
  order, and the order is load-bearing: the workspace opens on `styles[0]`.
- It is a LAYOUT AND A SET OF BLOCKS, never a second engine -- the Quote,
  Text, Meme and Commercial cards' own rule. `layoutCbQuote()` sits beside
  `layoutCommercial()` and is reached through `cardStyle`; the recorded
  hashes say the sixth layout touched nothing: `a14fcf56d18e9ea3`,
  `dadee5dc637029f2`, `3944407463`, `c2fa0c9799848332`,
  `275844263992ebdb` and the six default exports are all byte-identical.
  WORTH KNOWING, because it is the one thing that nearly went wrong: it was
  written as a second `layoutQuote()`, which SHADOWS the TODAY quote card's
  function of that name -- function declarations hoist, so the later one
  wins and the TODAY quote card was being handed a Commercial Break layout.
  The suite caught it. Two layouts in one engine cannot share a name.
- EVERY NUMBER IS MEASURED off the three supplied 1200x1500 references, one
  per colour treatment, found by scanning each for runs of colour:

  | | blue 383 | coral 384 | yellow 385 | master |
  |---|---|---|---|---|
  | quote box | x 82..1153 (1072), y 847..1305 | identical | identical | as measured |
  | eyebrow box | x 71..564 (494), y 784..851 (68) | identical | x 70 | x 71 |
  | image frame | x 832..1153 (322), y 66..550 | identical | identical | as measured |
  | ground block top | **976** | **976** | **990** | **976** |
  | lockup ink x | **87** | 110 | 110 | **98** |
  | frame border | L20 R20 T31 B32 | identical | T31 B31 | **uniform 20** |

  WHERE THE THREE DISAGREE IS WHERE THE INCONSISTENCIES WERE, which is what
  the brief asked to correct: the ground takes two of three, the border is
  UNIFORM 20 with the frame grown from the artwork (`frame = picture + 20`
  all round, so it behaves for a square and a landscape picture too), and the
  lockup's visible ink aligns to **x=98**, where the Title card already draws
  it, so both card types share one left edge in the same carousel. Both of
  those were decided by request.
- THE PRESET IS FIVE COLOURS AND A LOCKUP, NEVER A LAYOUT, and the references
  prove it: they are identical to the pixel across the three treatments, so
  the suite asserts that changing colour changes NO coordinate at all -- the
  brief's own test. The ROLES are the Title card's own, measured rather than
  assumed: ground `bg`, eyebrow box `box`, quote box `CB_WHITE`, frame border
  `bg`. The eyebrow's INK is the one addition, `qEyebrow`, and it is measured
  too -- white on blue's coral box and on yellow's blue box, and `CB_BG` blue
  on coral's yellow box. The quote itself is charcoal on its white box under
  every one.
- TYPE SOLVED, NOT EYEBALLED. The quote is **76px** and three independent
  measurements agree: the sheet's own line widths fit at a mean error of
  1.2px, the face's band heights to 0.4px, and the line pitch is exactly 76
  at leading 1.00. The eyebrow is **57px** -- its cap measures 38 exactly.
  The box's padding solves off the face band at 76px (ascent 56, descent 16)
  to exactly **58 above and 25 below**. Both blocks take the TODAY templates'
  own letter and word spacing, as the Title card's do.
- THE QUOTE MARK DOES NOT HANG, and that is a per-block decision rather than
  a change to the mechanism: `st.noHang` gates `leadHang()` in `hangShift()`,
  the ONE place a line's x is decided. Hanging is the TODAY quote card's
  typographic decision and its own reference asks for it; these three do NOT
  -- measured, their five lines all ink at x 112..115 with the opening mark
  on the same edge as every other line, inside a box whose own edge is 30px
  further left, so a hung mark would stand outside the white box entirely.
  Guarding the READER is what leaves every other card's expression the one it
  always evaluated.
- THE BOX GROWS UPWARD FROM A FIXED FOOT at 1306, which is the one way this
  card differs from the Title card, whose boxes fit their longest line. Its
  WIDTH is fixed at the reference's 1072 -- the brief asks it to keep its
  established horizontal width -- so a one-line and a nine-line quote sit on
  the same line at the bottom of the card. The CEILING is what stops it:
  `cbqCeil()` is 42% of the ground block, below which the card stops being a
  photograph with a quote under it and becomes a quote with a strip of
  picture.
- THE LADDER IS BOUNDED, **76 down to 62**, and the gain it is judged on is
  FITTING rather than evenness -- which is the honest difference from the
  Title card's headline, where a step has to earn itself against `cbEven()`.
  Past the floor the edit is REFUSED and the card says `Shorten quote.`,
  joining the mechanism the text card's floor and the meme card's captions
  already use (`guardedStyle()`, `guardedBlocks()`, `refuseEdit()`) rather
  than growing one of its own. Deleting can only shorten, so it always
  passes and the writer can always edit their way back out; a card LOADED
  past the limit is not an edit and is not refused.
- THE WRITER'S OWN LINE BREAKS come free and MUST: the two blocks carry
  `data-breaks` and the CLEAN-TEXT MODEL the Title card already has. The
  invariant at the head of this file is tested on this card in
  `tests/card-quote-cb.js` as well as on the Title card -- typed character by
  character, pasted whole, loaded from a record, and saved and reopened all
  give the same lines, the same size and the same box, and the record holds
  the two breaks the writer typed and none of the canvas's.
- HIGHLIGHT IS A THIRD EMPHASIS FLAG, `EM_MARK = 4` with a `MARK_TAG` of
  `<mark>`, which is the smallest extension the per-character flags allow and
  keeps every existing index working. It is the ONE emphasis that does not
  change the FACE -- it paints a rectangle behind the words -- so every face
  lookup masks it off with `EM_FACE = EM_BOLD | EM_ITALIC`, and the suite
  asserts that a highlight moves no glyph. The three lookups are in
  `measureFlagged()`, `hangShift()` and `drawLine()`; `vs[f & EM_FACE]` is
  identical to `vs[f]` for every flag that existed before, which is what
  keeps the hashes byte-identical. Both `readNode()` AND `inlineParas()` read
  the tag: the first was patched alone and the flags never reached these
  blocks, which compute theirs in the second.
  It is drawn as a pass BEFORE any type, the meme strips' own shape and for
  their reason: the bands are taller than the pitch, so two highlighted lines
  overlap and interleaving the passes would paint the second band over the
  first line's descenders.
  THE BAND STOPS AT THE BASELINE, which is measured and was got wrong first:
  the reference's yellow runs y 968..1048 on a line whose baseline is 1037,
  so it is the ascent plus 12.5px above and the SAME 12.5 below -- 56.5 + 25
  is its 81. Including the descender gives 97 and drops the yellow a sixth of
  a line into the copy below. Horizontally it runs x 191..809 where the
  marked words ink 201..803, so about 8px each side, and the pad is on the
  ADVANCE and never on the ink -- the Food card's rule, here because a
  highlight that wraps would otherwise start its two rects on two different
  edges. Both pads are em factors so they travel with the ladder.
  THE OVERLAY PAINTS NOTHING, and this is the one piece of emphasis that
  would: `<mark>` carries a yellow background and black type in every
  browser's own sheet, so `.edit-text mark` turns both off. Bold and italic
  need no such rule -- they inherit the transparent colour.
- IT BELONGS TO ALL THREE COMMERCIAL BREAK CARD TYPES, and within each to the
  CHARCOAL COPY ONLY. It was built here and the drawing pass was called
  inside this card's own branch of `render()`, so the Title card -- which has
  a charcoal headline on a white box of its own -- never got one. There is
  ONE call now, `drawCbHighlights(l)`, placed after every plate and before
  any type, which is the position the two existing calls already had:
  nothing is drawn between them and `syncInkNote(l)`, so moving it left the
  Quote and Discussion cards unmoved to the byte.
  CHARCOAL ONLY IS THE WHOLE ANSWER TO CONTRAST, rather than a mechanism for
  it. A highlight can then only ever sit behind charcoal type, so no ink is
  flipped under the writer and no run is drawn white on yellow (measured
  1.26:1, which is this card's own eyebrow) or yellow on yellow (the Title
  card's title, on the Blue preset). `highlightable(b)` is
  `isCbCard() && b.inkHex === MEME_INK` -- DERIVED from the colour the canvas
  actually fills the block with, never a list of names, so a preset or a
  block added later is answered with nothing to keep in step. It comes to
  `cbHead`, `cbqQuote`, `cbdHead` and `cbdCta`, which are exactly the four
  editables the markup already gives `.on-light`; that agreement is the
  confirmation that this is the card's own distinction and not a new one.
  It NARROWS this card, which is recorded rather than quietly done: the gate
  was `isCbQuote()` for the whole of it, so the eyebrow could be highlighted
  too. Nothing is lost from a card that carries one -- `RICH_TAG` keeps
  `<mark>` on every block regardless, so the markup survives -- it is simply
  not painted where the yellow would be illegible.
  THERE ARE TWO GUARDS AND THEY ANSWER DIFFERENT CASES, which was confirmed
  by removing each in turn and watching which assertion failed rather than
  reasoned about. `RICH_TAG` keeps `<mark>` on every block in the engine, so
  a paste carrying one into a TODAY headline sets `EM_MARK` flags today --
  `tests/card-invariants.js` asserts that the flags DO arrive and that not one
  yellow pixel does. What keeps THAT card clean is the CALL SITE,
  `if (isCbCard())`: with the per-block gate removed the TODAY card still
  painted nothing. The PER-BLOCK gate's own case is a non-charcoal block ON a
  Commercial Break card -- removed, the Quote card's white eyebrow painted a
  yellow band behind itself, which is the assertion that bites.
- TWO GATES ON ONE FEATURE, WRITTEN SEPARATELY, IS THE BUG THIS RECORDS. The
  Discussion card shipped with `syncEmphasisRow()` testing
  `isCbQuote() || isCbDiscussion()` and `emphasise()` still testing
  `isCbQuote()`, so on that card the button ENABLED ITSELF and the click was
  swallowed: a live control that did nothing at all. The suite missed it
  because every highlight check in this repository set `<mark>` markup
  directly rather than clicking the button. The fix is not a second edit to
  the second gate -- it is ONE predicate all three readers share, the
  button's state, the action behind it and the drawing pass, and a suite
  that drives the real control.
- `markedSelection()` ASKS TWO QUESTIONS AND BOTH ARE NEEDED. A caret or a
  drag INSIDE a highlighted run is answered by walking the range's
  ancestors; a selection that CONTAINS one is not, because select-all puts
  the range's `startContainer` on the editable itself rather than on a text
  node under the mark. With only the walk, select-all over highlighted copy
  read as unmarked and the click wrapped a SECOND `<mark>` around the first
  -- nested marks, and a highlight that could not be taken off the way it was
  put on. Touching any mark now means the click CLEARS, which is what
  `toggleMark()`'s own off-branch already did, so the predicate and the
  action agree and the toggle is two-state.
- `opticalLeft()` WAS READING THE CANVAS'S LEFTOVER ALIGNMENT, and that is a
  bug this card's highlight exposed rather than introduced.
  `actualBoundingBoxLeft` is measured FROM THE ALIGNMENT POINT, so under
  `textAlign: 'left'` it is the first glyph's own side bearing and under
  `'center'` it is half the line's advance -- and `drawLine()` leaves the
  canvas CENTRED on its way out, so only the FIRST line of a block was ever
  measured under the alignment it is drawn in. Measured: lines 2 to 5 of a
  highlighted quote were drawn 350px right of line 1. It sets the alignment
  itself now and puts it back. Every other caller is unchanged, because they
  were already being measured left-aligned.
- THE FRAME DOES NOT MOVE, and that is a decision rather than an omission:
  all three references place it identically, this card's own rule is that
  THE PICTURE IS CROPPED IN PLACE, and a draggable frame would need the
  second editing mode the meme card deliberately dropped. So the writer
  controls the WIDTH -- which is what a book cover's shape actually needs --
  and the crop, and nothing else. The height follows the picture's own
  aspect, because the artwork is shown WHOLE: a book's title and its
  author's name are the point of putting it on the card, so it is CONTAIN
  and never cover, and `Reset` is the undo for the zoom and the pan that are
  the only things able to hide any of it.
- IT HAS ONE RAIL, derived rather than written down: the frame's bottom may
  not reach whatever the quote's stack puts under it -- the eyebrow when it
  is shown, the white box when it is not -- with the BUBBLE's own clearance
  between, because "keeps off the type" should mean the same number
  everywhere in this engine. A picture FITS ITSELF ON ARRIVAL, stepping the
  float's own 6% down from 322 to the first width with room, and NEVER AGAIN:
  a size the writer chose is not altered behind their back. THE COPY WINS, so
  a quote that later grows into the frame HOLDS it -- never clipped, never
  drawn over the eyebrow, never shrunk -- says `No room for the image.`, and
  puts it down again by itself at the size it had the moment there is room.
  When nothing fits at all the reference's width is kept rather than the
  smallest tried, so shortening the quote brings back the composition the
  references show rather than a thumbnail.
- COLOUR AND THE PHOTOGRAPH ARE SHARED BY THE TWO CARD TYPES and live in the
  SHARED panel with `data-styles="commercial cbquote"`. They are not one card
  switching layouts -- a style button starts a NEW card -- but they bind the
  same element ids, so a second Colour row or a second file input would be a
  second binding to keep in step, which is the whole reason that panel
  exists. The well's photograph IS `cbPhoto`. What is left in the Quote
  card's own panel is the eyebrow's switch and the bordered image, and a
  quote card therefore shows exactly five groups: Emphasis, Colour, Photo,
  Show and Image.
- A FILE DROPPED ON A COMMERCIAL BREAK CARD went into `photo`, the full-bleed
  field neither layout reads, so the dragover wash said a drop would land and
  then nothing happened. It goes to the picture under the pointer now: on a
  quote card the INSET inside its frame and the well everywhere else, which
  is the order the pan already uses.
- TWO BLOCKS SIT ON A WHITE BOX under every preset -- the Title card's
  headline and the Quote card's quote -- so they keep the `.on-light` class
  the markup gives them and `syncInkVars()` excludes both from the toggle
  that follows the coloured box. Toggling the quote's would turn its charcoal
  rings off on the two presets whose box is dark, over a box that is still
  white. The caret, the placeholder and the selection come from `cbInks()`,
  which gained the two blocks; without them they were the card's own White on
  a white box, which is the meme caption's recorded bug and had already been
  repeated once on this card.
- The card is PROOFREAD as display copy, both blocks: an eyebrow in title
  case and a quote that is a fragment would both be nagged at by the
  sentence-level rules.

### The Quote card's refinements, and four measurements that were wrong

Eleven corrections were asked for after the card shipped. Four of them were
MY OWN MEASUREMENT ERRORS rather than design changes, and they are recorded
here as errors so the next reading of these references starts from the right
numbers.

- THE EYEBROW BOX IS **95** TALL, NOT 68, and it is painted OVER the white
  quote box rather than above it. The first reading scanned a column that
  crossed the white box, whose top is 847, and stopped there; read at x 76,
  left of that box, the coral runs 784..878. So the box is 95 deep, it
  overlaps the quote box by **31**, and at 68 the words sat flush on its own
  foot -- which is exactly the fault the brief reported.
  THE LINE'S OWN INK IS CENTRED IN IT, which is the Food card's rule and
  what the brief asks for in its own words: measure the letterforms, do not
  trust the line box. An all-caps label inks its cap height and nothing
  more, where the face's band reserves room for ascenders and descenders it
  has none of. Measured after: 29 above and 29 below.
  THE BOX FITS ITS TEXT, by request, with 45 of padding each side measured
  on the INK at both ends -- `cbWidest()` gained an `inkRight` option and
  `opticalRight()` is its one caller. That is a deliberate deviation from
  the references, which pad their own label 45 left and 102 right: centring
  the words inside that fixed box would have taken them off the single left
  edge the lockup, the eyebrow and the quote all share. Measured after:
  45 and 45.
  It is the SECOND box in the engine padded on its ink. The Title card's
  two sit deliberately on the ADVANCE, because a box fitted to a line of
  display type should not breathe in and out with whichever glyph ends it;
  a label and a highlight are fitted to letterforms, which is what the eye
  judges.
- THE INSET FRAME IS ONE FIXED **322x485** AT (832, 66), and the "uniform
  20px border grown from the artwork" reading it shipped with was wrong.
  The references measure 20 at the sides and 31 at the top and foot, which
  looked like a border that was not uniform; it is not a border at all.
  Their artwork is **281x423**, a 2:3 book cover, CONTAINED and centred in a
  fixed frame -- (322-281)/2 is 20.5 and (485-423)/2 is 31. One fixed frame
  with the picture inside explains both numbers, and it is what the brief
  then asked for outright. Measured after, with a 2:3 picture: 20/20/31/31.
  So the artwork is CONTAIN and never cover -- a book's title and its
  author's name are the point of putting it on the card -- and the
  letterbox either side is simply more of the border. `panelImageMetrics()`
  picks `Math.min` instead of `Math.max` on a `contain` flag; every caller
  that sets none evaluates the expression it always did. Zoom above 1 crops
  deliberately and Reset undoes it.
  THERE IS NO SIZE CONTROL. No slider, no corner handles, no fit-on-arrival,
  so the three treatments are geometrically identical by construction rather
  than by a check.
- THE FRAME'S HIT NODE PAINTED A BLACK BOX OVER THE PHOTOGRAPH, on screen,
  from the moment the frame was made movable until it was reported. It
  shipped as a bare `<rect class="image-hit">`, and every rule the stylesheet
  writes for this chrome is a DESCENDANT selector --
  `.image-hit-rect { fill: transparent }`, `.image-hit.is-sel
  .image-hit-rect`, `.image-hit.is-blocked .image-hit-rect` -- so it matched
  none of them and took SVG's own default fill, which is BLACK. Measured, the
  node computed `rgb(0, 0, 0)`. It is `makeImageHit()`'s shape now: a `<g>`
  carrying the state classes with an `.image-hit-rect` inside it.
  THE SELECTION RING WAS THE SAME FAULT FROM THE OTHER END and is fixed by
  the same change -- with no rule matching, picking the frame up showed
  nothing at all. It is the coral ring every other picture gets.
  WHY THE SUITE PASSED OVER IT, which is the part worth keeping: the overlay
  is SVG ABOVE the canvas, so it is invisible to `getImageData` and absent
  from the export -- every exported JPG was correct throughout, and every
  assertion in this repository about this card reads canvas pixels.
  `tests/card-quote-cb.js` reads the node's COMPUTED FILL now, which is the
  only thing that could have caught it, and the check was confirmed by
  putting the bare rect back and watching it fail.
- THE CONTROL IS CALLED THE **INSET IMAGE**, by request. It said `Image`,
  which named none of the card's pictures in particular and sat directly
  under a `Photo` control that fills the whole top of the card. It takes the
  BUILDER'S OWN WORDING for the analogous control, down to `Add image` and
  `Remove the inset image`, rather than becoming a fourth name beside the
  three recorded above -- background image, inset image, social comment. It
  was `Inset` alone for one build, on the reasoning that this frame is fixed
  and bordered where the Builder's floats and resizes; one name across the
  toolbox was preferred, so the difference is a property of the card rather
  than of its label. `tests/card-quote-cb.js` asserts the two labels are the
  SAME STRING, read off both elements, so they cannot drift apart. The ids
  are untouched (`cbqInsetLabel`, `cbqInsetPick`, `cbqInsetFile`), which is
  this repository's standing rule: a mechanical rename buries the change that
  matters.
- WHAT THE WRITER SETS IS WHERE IT SITS. The frame moves with the bubble's
  own two-stage gesture -- the first selection picks up the FRAME and a drag
  moves it with its size locked, a second click puts it in ADJUST mode where
  the frame holds still and the picture pans inside -- and an Adjust toggle
  beside the zoom says which mode is live, the rule this repository already
  records for the inset image.
  It keeps its OWN selection rather than joining the two-slot `insets` map:
  those pictures are ANCHORED TO THE TYPE with their x derived, a documented
  invariant this frame is the exception to, and keeping it separate is what
  leaves that rule unwidened. The geometry it uses -- the clamp, `panBy()`,
  the overlay's hit rect -- is the shared machinery.
  `cbqInsetArea(l)` IS THE WHOLE OF THE RAILS and is read fresh on every
  render, so the quote box growing upward recalculates it: the whole frame,
  border included, stays inside the Instagram grid's cut line
  (`SafeAreas.visible('ig-grid')`, read from the shared table rather than
  typed -- the Franchises page loads it now, the Builder still does not and
  `tests/safe-areas.js` still says so), off the card's edges by the 8px the
  reference's own right edge leaves, and above whatever the quote's stack
  puts under it. The permitted region is a RECTANGLE, so a blocked drag is
  an exact clamp rather than an escape: a position that is still legal is
  never moved, and one that is not moves the shortest distance. Measured, a
  drag to (-500, 2000) lands at (46, 258), the area's own corner. With no
  room at all the picture is HELD and the card says so, and it is never
  silently resized.
- THE QUOTE MARK HANGS AGAIN, which reverses this file's own earlier note:
  `st.noHang` is gone. The references do NOT hang -- their five lines all
  ink at 112..115 -- so this is a design decision taken OVER the reference
  match, by request, to match the TODAY Quote card.
  IT COSTS THE MEASURE 14px, and that is recorded rather than hidden.
  Measured, the opening mark's advance at 76px is 44.84 and its ink begins
  4 inside that, so it reaches 40.84 left of the first letter's pen --
  against a pad of 31, which would have put it on the coloured ground
  outside the white box. By request the text column moved in rather than
  the right pad tightening -- first to a FIXED `CBQ_PAD_LEFT` of 45, which
  was NOT ENOUGH and is recorded under the third governing rule as the fault
  it was: measured on the rendered card, the letters inked on x 128 and the
  MARK on x 89, which is seven pixels inside a box whose edge is 82, against
  a right pad of 31. The mark was inside the box and still pressed on it, and
  the test that passed it only asked whether it was inside.
  THE COLUMN IS DERIVED NOW, AND CONDITIONAL ON THE MARK BEING THERE, which
  is that rule's own statement: `cbqLeadReach()` and `cbqQuoteBox(reach)`.
  The pad is `CBQ_PAD_X` -- the right pad itself -- plus the mark's measured
  reach, so the MARK keeps the same 31 the right side keeps and the first
  LETTER still inks on the column every line below it inks on; with no
  opening mark nothing at all is reserved and the box is a symmetric 31/31.
  Measured at 76px with the template copy: pad **70.08** and a **970.92**
  measure quoted, **31** and the full **1010** unquoted, and the first
  visible glyph 31 off the box edge in BOTH. The pad varies a few pixels with
  the first letter's own bearing (52.6 on a single mark, 76.8 on a `“H`) and
  the 31 does not, which is the whole point of deriving it.
  IT IS RECOMPUTED PER CANDIDATE SIZE, which reverses this file's own earlier
  "one number at every size": the hang shrinks with the type, so a pad sized
  at 76 would leave a 62px mark adrift of the edge it is aligned to. Measured,
  the gap holds at 32 with pads of 70.08 at 76px, 64.10 at 70 and 59.86 at the
  floor of 62. The earlier reasoning -- that a column moving as the ladder
  steps re-breaks copy for no reason the writer can see -- was about a column
  moving UNDER the writer; adding or deleting a mark is a change they are
  making, watching and can undo. The two are not the same case.
  WHAT IT COSTS, recorded rather than hidden: typing an opening mark narrows
  the measure by about 41px, so at the FLOOR the edit can be refused.
  Searched over a growing corpus, the ladder's eight steps absorb it
  everywhere else, and the only copy for which the two forms differ is copy
  the floor is already holding -- one that sets at 64px bare and would need
  62 and a twelfth line quoted. `tests/card-quote-cb.js` pins exactly that
  case: the edit is refused, not one pixel moves, and deleting can only
  shorten, so the writer can always edit their way back out.
  WHEN A LINE HANGS, THE OPTICAL EDGE IS ITS FIRST LETTER, which
  `hangShift()` was getting wrong: the ink correction was measured on the
  MARK, whose own bearing is 4px at 76, so the first letter landed at x 123
  where every line under it inked at 128 -- precisely the alignment the hang
  exists to produce. It is measured on the line WITHOUT that character now.
  Only a line that both hangs AND is ink-aligned reaches it, which is this
  card alone. Measured after: 128 on all five lines.
- A QUOTE IS SET GREEDILY AND THEN POLISHED, not balanced, and the
  difference was measured off the references rather than argued. Greedy
  wrapping of the reference's own copy gives 955 / 1002 / 926 / 862 / **253**
  -- a one-word last line, exactly the widow the brief names -- where the
  reference sets 936 / 987 / 845 / 703 / 441, which is the greedy setting
  with one word pulled down. The full squared-slack DP gives
  955 / 702 / 735 / 824 / 782, more even than the design and mechanical with
  it.
  `polishLines()` IS that fix and was already here: gated on a genuine fault
  -- a one-word last line under 45% of the longest, or any last line under
  30% -- so it does nothing to copy that already sets well. It is
  deliberately NOT the Title card's `cbBalance()`: a headline is one to four
  lines of display type in a box fitted to it, where evenness IS the design;
  a quote is five lines of running copy in a box of fixed width, where it is
  not.
  `breakCandidates()` HARD-CODED `BOX_W` and now takes the measure as an
  argument, defaulting to it -- the same change the Food engine's port of
  this pass needed, for the same reason: this card sets in 964 to 1010
  depending on the mark, and the headline card in 1000, and a hard-coded
  measure would let a candidate overrun one of them.
  Measured on a quote whose greedy setting strands `now.”` at 23% of the
  longest: the pass pulls it back to `single day now.”` at 71%.
- THE TEMPLATE COPY WAS REPLACED for the same reason the Title card's was:
  it demonstrated the card's worst case. The old placeholder's longest line
  filled 80% of the measure where the reference's fills 98%, so the card
  opened looking like it had a layout fault when it had a copy one. The new
  copy sets five lines at 95% with the box top on the reference's own 847,
  and it echoes the Title card's brief-supplied phrasing.
- THE HIGHLIGHT IS PADDED ON ITS INK, not on its advance, which is the
  second of the two exceptions above. Padded on the advance the visible gap
  at the two ends differs by each end glyph's own side bearing, up to 6px
  apart; measured after, both gaps are 9. The band was already right -- the
  reference's 81px at 76, the ascent plus one pad above and the same pad
  below the BASELINE -- and is unchanged.
- THE CONTRAST NOTE WAS JUDGING THE WRONG FOREGROUND, and this is the fault
  the brief's screenshot showed: `inkContrast()` measured `ink`, the CARD's
  colour, for every box marked `body`, and a Commercial Break card leaves
  that at White while drawing its quote in charcoal on a white box. It read
  **1.2:1** and opened every Quote card with a warning about type that is in
  fact 11.3:1. The rows are grouped by each block's own `inkHex` now, which
  the layouts have carried since the Title card shipped.
  TWO MORE FAULTS WERE UNDER IT. The backdrop was sampled at 60x75, a
  twentieth, where the eyebrow's 95px band covered three cells and one of
  them was mostly the white box -- it is sampled at a FIFTH now, 72k pixels
  rather than 4.5k, which draws nothing and so moves no card's pixels. And
  `syncInkNote(l)` ran BEFORE the Commercial Break plate was drawn, so the
  quote was judged against whatever the previous frame had left on the
  canvas; it runs after the plate and the highlight and before the type,
  which is what "the backdrop" means.
  Measured after, which is the checking the brief asks for: the quote
  against its white box **11.27:1**, with a highlight in it 10.85, the
  eyebrow against its coral rectangle **2.72:1**.
  AND THE NOTE SAYS NOTHING ON THIS CARD, which is the white-over-the-
  gradient exemption's own rule: a checker must never open the tool with a
  warning about the approved design itself. Every colour here is the
  preset's -- three approved combinations, no picker, no free colour -- and
  measured correctly five of the six pairings fall under 3:1, with no
  control the writer could answer them with. The RATIOS ARE STILL COMPUTED
  and are on the test API as `inkRows()`, so the validation runs and is
  pinned; what is suppressed is the nagging.
- FRANCHISES ARE A GROUPING, and Commercial Break is the one workspace that
  has them. `brand.js` gains a `franchises` array -- the first is **Our 1
  Question**, holding Title and Quote -- while `styles` stays the FLAT list
  of everything the workspace renders, because that is what the engine,
  `setState()`'s validation and the stub panel read. A CARD'S FRANCHISE IS
  DERIVED FROM ITS STYLE KEY and never stored: one lookup, nothing to go
  stale, and every card saved before this resolves without a migration.
  The two dropdowns are `assets/carousel.js`'s, opt-in the same way
  `features: { duplicate, reorder }` is, and they REPLACE the left column's
  tiles on that workspace -- the column is gone from the page and the grid
  is two tracks, chosen with `:has(> .rail-col)` so no page needs a class of
  its own. The other three workspaces are untouched and keep their tiles,
  which `tests/franchises.js` checks.
  CHANGING EITHER SELECT STARTS A CARD and never converts the selected one,
  which is the rule the style buttons already followed: a Title card and a
  Quote card do not hold the same copy, so converting in place would either
  throw work away or leave fields the new layout cannot show. Selecting a
  thumbnail sets both selects from the card you are on.
  THE FRANCHISE SELECT IS NOT BUILT WHILE THERE IS ONE FRANCHISE, by request,
  and the condition is read from the DATA rather than switched on: "Our 1
  Question" is the only Commercial Break franchise, so that control had one
  answer, and a control with one answer can only make the card wrong -- the
  rule Align already follows on the meme card and the style bar follows for a
  style with no layout. Add a second franchise to `brand.js` and the select
  appears beside Card type with no further change, which `tests/franchises.js`
  drives by serving the brand record with one appended.
  NOT BUILT rather than `hidden`, which is the usual trap here:
  `.franchise-field` sets `display: flex` and an author rule outranks the UA's
  `[hidden]` -- the same fact `.control-group[hidden]` and `.tool-panel[hidden]`
  are written for. With one child the row's flex `gap` has nothing to sit
  between either, so no empty space is left where the field was: measured, the
  row is 36px and its one field is 36px.
  THE GROUPING IS UNTOUCHED and still does its work unseen -- `franchiseOf()`
  is what decides which card types the type select lists, and a card's
  franchise is still DERIVED from its style key rather than stored.

## Franchises — the Commercial Break Discussion card

- COMMERCIAL BREAK HAS THREE CARD TYPES NOW: **Title** opens a carousel,
  **Quote** answers, and **Discussion** closes it by asking the audience in.
  The keys are `commercial`, `cbquote` and `cbdiscussion`; only the LABELS
  are the team's words, which is this repository's standing rule. It is a
  LAYOUT AND A SET OF BLOCKS in the one engine, never a franchise, a
  workspace or a second editor -- `layoutCbDiscussion()` sits beside
  `layoutCommercial()` and `layoutCbQuote()`, under a name no other layout
  has, which is the trap that nearly shipped a Commercial Break layout into
  the TODAY quote card.
  `isCbDiscussion()` joins `isCbCard()`, and THAT ONE EDIT carries
  `alignLeft()` (left-set), `gradientOn()` (no scrim), `judged()` (the
  contrast note stays quiet on a palette the writer cannot change),
  `guardedStyle()` (the hard floor) and `headlineCard()` (so the hidden TODAY
  blocks are not proofread). Every one of them already read the predicate
  rather than the key: guard the reader, never fork the file. The recorded
  hashes say the seventh layout touched nothing -- `a14fcf56d18e9ea3`,
  `dadee5dc637029f2`, `3944407463`, `c2fa0c9799848332`, `275844263992ebdb`
  and the six default exports are all byte-identical.
- EVERY NUMBER IS MEASURED off the three supplied 1200x1500 references, found
  by scanning each for runs of colour -- and the three are IDENTICAL TO THE
  PIXEL on geometry, which is what says a preset here is colours and a lockup
  and never a layout. The same finding the Quote card's own three gave.

  | | measured (blue) | what ships |
  |---|---|---|
  | main white box | x 91..1141, y 315..1226 | **x 100..1100**, the card's own column |
  | main offset | +47, +51 | one constant, **30** |
  | CTA white box | x 228..1101, y 1318..1429 | right edge **1100**, fitted to its line |
  | CTA offset | +21, +29 | the same **30** |
  | main type | Black, left, pitch 80 | **78**, see below |
  | CTA type | cap 38 | **`CBQ_EYEBROW` itself** |
  | lockup ink | x 95..402, y 84..143 | `CB_LOGO_*`, unmoved |

  THE SKETCHES' OWN INCONSISTENCIES are the ones the brief asked to correct,
  and they are recorded rather than quietly fixed: the two white boxes' right
  edges disagree (1141 against 1101), the two offsets disagree, and the main
  box's vertical padding is 50 above against 66 below. The sketch also fills
  its box with the same sentence twice over.
- THE GRID IS THE CARD'S OWN, so there is no new margin anywhere on it. The
  main white box is `CB_PEN` each side -- the 1000px column every other card
  in this engine sets copy in, and the width the Title card's photograph
  occupies, so the three card types share one edge in one carousel. The
  CTA's right edge is that same 1100, which is what makes the brief's "the
  two right edges align" true BY CONSTRUCTION rather than by a check: the
  box is placed by its right edge and grows LEFTWARD to fit its line.
  Measured on the rendered card: both at 1100, the rectangle's left at 70
  against the Instagram grid's cut at 37.5, and the stack **449 above and
  449 below** between the lockup's ink and the call to action's rectangle.
- THE OFFSET RECTANGLE IS THE WHITE BOX TRANSLATED UP AND LEFT, identical in
  size, for both boxes. So it follows its box's dimensions for nothing --
  there is one constant and no second place for an offset to live, which is
  what the brief means by "do not allow the offsets to become inconsistent as
  text changes". **30** is between the sketch's own two, by request: 48
  behind the 112px-tall call to action would be nearly half its height.
- THE SIZE WAS SOLVED, AND THE ANSWER CORRECTS THE OBVIOUS READING. The
  references' line PITCH is exactly 80 over nine gaps, which at leading 1.00
  reads as 80px type -- but fitting the six measured ink widths against the
  real face gives a mean error of **1.8px at 78 against 19.0 at 80**, and the
  ink BAND heights (56, 57, 59 with no descender) sit nearer 78's 58 than
  80's 59.5. Two measurements of three say 78, and the pitch is explained
  without contradiction: Figma's AUTO line height for this face is about
  1.026em, which over 78px type is exactly the 80 measured. So the reference
  is 78 on auto leading and the card sets 78 at the engine's own 1.00.
  THAT MATTERS BEYOND THE ONE NUMBER: 78 is the floor of `CB_HEAD_SIZES`, so
  **the ladder is that array ITSELF, whole and unmodified** -- 88, 86, 84,
  82, 80, 78. Not one number is invented, which the brief asks for twice.
- THE SIZE RESPONDS TO THE AMOUNT OF COPY, AND THAT IS A DIFFERENT RULE FROM
  "THE LARGEST SIZE THAT FITS" -- which is what it was first built as, and it
  does not work here. The ladder spans eleven per cent, so a fitting sweep
  can only ever move copy already within eleven per cent of overflowing:
  measured, a seven-line statement set at 88 fitted the band comfortably and
  would never have stepped, where the brief asks for short copy large, medium
  copy intermediate and long copy at the references' own size.
  So the step is read off the copy's OWN SETTING AT THE TOP SIZE, which is a
  rendered measurement rather than a character count, and the rule is one
  line of arithmetic rather than a table: A STATEMENT OF ONE OR TWO LINES
  TAKES THE MAXIMUM, AND EVERY TWO FURTHER LINES COST ONE STEP. The TWO is
  measured rather than picked -- the references' own copy sets in twelve
  lines at 88, so a step per line would hit the floor at seven and spend the
  whole ladder on copy half the design's length.
  Measured across four lengths: a one-line question at **88**, a short prompt
  at **86**, the template's own placeholder at **82**, the references' own
  copy at **78**. The band is a LIMIT on that choice and is applied second,
  so copy is never set smaller than its length asks for.
- THE STACK IS CENTRED between the lockup and the call to action, by request,
  so a short statement gets equal air above and below rather than a tall
  panel with a hole in it. The band's top is `CB_BOX_TOP` ITSELF -- the y the
  Title card puts its own first element on, which is the 44 this family keeps
  below a lockup whose ink ends at 146 -- and reading the constant rather
  than recomputing it from the artwork also means the band does not depend on
  an image having loaded, which the first layout cannot assume. The band is
  inset by that same 44 above the call to action's rectangle, which is why
  centring in the band IS centring between the two things a reader sees.
- PAST THE FLOOR THE EDIT IS REFUSED, through the mechanism that already
  exists -- `guardedStyle()`, `guardedBlocks()`, `rememberText()`,
  `refuseEdit()` -- and the warning asks for shorter copy OR ANOTHER CARD,
  which is the brief's own wording. Nothing is truncated and the type is
  never set below 78. A card LOADED past the limit is not an edit and is not
  refused; it is drawn at the floor and flagged, the rule `tests/card-text.js`
  already records.
  The warning reads `textRefused` and NOT `refusedCause`: the cause is the
  Title card's three-way fault and is null here, so the flag that survives
  the repaint restoring the card is the one to read -- the meme and text
  cards' own. Built on `refusedCause` the refusal was silent, which is what
  the first run of the suite caught.
- THE CALL TO ACTION IS `CBQ_EYEBROW` ITSELF rather than a copy of its
  numbers: the brief asks for the Quote card's own eyebrow specification, so
  a later change to one changes both, and the suite asserts the two records
  are identical rather than that they happen to match. Its size NEVER enters
  the main ladder -- measured at 88, 82 and 78 of main text, it is 57 at
  every one.
  IT IS MEASURED IN ONE STYLE AND DRAWN IN ANOTHER, differing in `boxLeft`
  alone, and that is not tidiness: the measure cannot know where the box
  starts until the box has been sized by that measure, and drawn in the
  measuring style the line pens on the card's own margin and lands outside
  its box entirely. Which is exactly what the first render did.
  TOO LONG IS ASKED ABOUT, NEVER SHRUNK AND NEVER CUT. It wraps, the box
  grows taller with it and the warning asks for fewer words -- the fault made
  visible rather than hidden, because nothing this card draws is truncated.
  A taller call to action eats the band the main block is centred in, so a
  long one over long copy correctly reports the MAIN block's fault first.
- THE CONDITIONAL HANG AND THE WRITER'S OWN BREAKS come free and were taken
  rather than rebuilt: `cbqLeadReach()` is already generic over text, style,
  size and flags, so an opening quotation mark buys its own room and copy
  without one reserves none at all -- measured, pad 85.6 quoted against 45
  bare, with the first visible glyph 45 off the box edge either way. The two
  blocks carry `data-breaks` and the clean-text model, so `inlineParas()` is
  untouched, which is exactly what caused the frozen-break regression.
- BOTH BLOCKS SIT ON A WHITE BOX under every preset, so both are charcoal,
  both carry `.on-light` and both are excluded from the toggle that follows
  the coloured box. `ON_WHITE` is that exclusion named once rather than
  tested in place: it was a hard-coded pair the Quote card left behind, and
  this card would have had to extend it anyway. The caret, the placeholder
  and the selection come from `cbInks()`, which gained the two blocks --
  without them they are the card's own White on a white box, which is the
  meme caption's recorded bug and had already been repeated twice.
- THE TOOLBAR IS CARD TYPE, EMPHASIS AND COLOUR AND NOTHING ELSE, and the
  card needs NO PANEL OF ITS OWN to get that: `syncStyleBar()` hides every
  style panel whose `data-style` does not match and leaves `shared` showing,
  so the shared panel's Emphasis pair and Colour row are the whole of it and
  `toolsTitle` reads `Discussion controls` for free. `ctl-cb-colour` gained
  the style in its `data-styles` and `ctl-cb-photo` deliberately did NOT --
  this is a text-only card. No control for size, padding, rectangle position
  or logo placement exists, which the brief asks for in those words.
- THE PERMANENT RULES this card is built on, which the brief asked to be
  written down:
  - All colour treatments share identical layout geometry; a preset changes
    five colours and a lockup and never a coordinate.
  - Related decorative rectangles keep ONE offset, derived from their box so
    they cannot drift as the text changes.
  - Main editorial text may scale, within approved typography limits and
    never outside the family's own sizes.
  - Call-to-action typography is fixed and independent of that scaling.
  - Automatic wrapping never modifies canonical user-authored content.
  - Hanging punctuation responds to the actual presence of a quotation mark.
  - Optional punctuation reserves no space when it is not there.
  - Readability, optical balance and hierarchy come before maximum size.
  - All essential content stays inside the approved social safe areas.

## The Split Image tool

- `split-image/` is its OWN small engine, registered under TODAY.com as
  **Split image template** and sitting at the repository root rather than
  under `editorial-templates/` -- the registry already knows both facts, which
  is why the Back control resolves its shelf correctly.
- EVERY LAYOUT DIVIDED EVENLY until the hero split, and that was not a rule
  written down anywhere: it was `w / layout.count`, in TWO places that had to
  agree.
  `panelEdges(layout, extent)` IS THE ONE PLACE A BOUNDARY IS COMPUTED now,
  returning the cumulative edges `0..count` along the split axis.
  `getPanelRect()` reads a pair of them and `drawDividers()` strokes the
  interior ones, so the rect and the white line drawn on it cannot disagree --
  the Cover card's `tileAt()` rule, for its reason: written out twice they
  eventually answer "where does this panel end" differently.
  WITH NO `fractions` EVERY EDGE IS THE EXPRESSION BOTH CALLERS ALREADY
  EVALUATED, which is what leaves the four even layouts byte-identical: all
  **nine** rendered layout-and-size combinations hash the same before and
  after (`wide 2 eda6e98651ae8fbc`, `3 31bed1474fb24bca`, `4 1d8dc6ecd41fddb8`,
  `4g 15e102a523bab1b5`; `hd 2 248f54bb33d15c00`, `3 c3f54482ee39c55e`,
  `4 cd12c2ebb1ceafaf`, `4g 208ee180ba7e158f`; `square 2 7dec7a1f7493af7c`).
  Guard the reader, never fork the file.
- THE HERO SPLIT IS **60/40** AND IS STORED AS A PROPORTION, never as pixels,
  so one record is right at every size it is offered on: 1440/960 on the
  2400x1200 canvas, which is the supplied mockup, and 1152/768 on 1920x1080.
  `'hero'` is `[0.6, 0.4]` and is the only uneven layout.
  MEASURED off the supplied figure by scanning it for runs of colour: two
  blocks of 601 and 398 of its 1074px width, a ratio of **1.510** against
  1440/960's **1.500**, both full height. THE FIGURE'S OUTER WHITE MARGIN IS
  ITS OWN PRESENTATION AND NOT GEOMETRY -- it is asymmetric, 27px left against
  40px right -- and this tool draws no outer margin at all. The gap between
  the blocks is the DIVIDER, which is the existing 12px white stroke centred
  on the boundary, confirmed with the user and unchanged.
  Measured off the rendered canvas afterwards: the divider inks x1434..1445 on
  the wide hero (12px, centre **1440**), against the even 2-split's own centre
  1200 -- so the visible panels are 1434 and 954, the boundary's 12px being
  shared 6 each side exactly as every other layout shares it.
- A MIRRORED 40/60 TWIN SHIPPED BESIDE IT AND WAS REMOVED BY REQUEST, the same
  day, and that is recorded rather than quietly dropped -- the safe-area
  guides' own rule, so it is not later re-added as a missing feature. It was
  `'hero-right'`, `[0.4, 0.6]`, and it drew its divider at x954..965 on the
  wide canvas (centre **960**). Removing it was a DATA change and nothing more:
  `panelEdges()`, `getPanelRect()`, `drawDividers()`, `SQUARE_ONLY_LAYOUT`,
  `setLayout()`, `setSizeMode()` and `updateSplitsUI()` are all generic over
  the ids in `LAYOUTS`, and the tool keeps NO saved state -- it loads no
  `assets/store.js` and `layoutId` is a module-level `let` starting at `'2'`,
  so no record anywhere can carry a removed id and no migration was needed.
  Measured before and after: all NINE remaining rendered layout-and-size
  combinations byte-identical, the hero split's own two included.
- EVERYTHING ELSE FOLLOWED FOR FREE, which is the test of whether the shape
  was right: `panelImageMetrics()`, `drawPanelImage()`, `drawPlaceholder()`,
  `drawDragHighlight()`, the clip in `render()`, the pan clamp and
  `pointInRect()` are all written against the bbox `getPanelRect()` returns,
  so not one of them was edited and upload, drag-to-reposition, zoom,
  drop-onto-panel and export all work on the uneven layout unchanged.
- THE SQUARE DISABLES IT WITH NO RULE OF ITS OWN. `SQUARE_ONLY_LAYOUT` is
  `'2'` and `updateSplitsUI()` already computes
  `allowed = sizeMode !== 'square' || id === SQUARE_ONLY_LAYOUT`, so any other
  id is refused there by construction, and `setSizeMode()` already falls back
  to `'2'` when the square is chosen while a disallowed layout is live. That is
  the whole of the "wide and 16:9 only" decision -- it needed no code, and
  `tests/split-image.js` asserts the CONSEQUENCE (the square offers exactly
  one layout) rather than the cause, so a layout added later without thinking
  about the square is caught.
- THE LABEL IS PLAIN `Hero-Split`, WITH NO `(Left)`, and it sits beside
  `2-Split` because both are two-panel. It carried `Hero-Split (Left)` for as
  long as the mirror stood next to it -- the row's own
  base-plus-parenthesised-variant pattern (`4-Split` / `4-Split (Grid)`) -- and
  with the mirror gone there is no side to tell it apart from. A control with
  one answer does not name a choice that does not exist: the rule Align follows
  on the meme card, the Franchise select follows with one franchise, and the
  style bar follows for a style with no layout.
  THE ROW'S WIDTH WAS MEASURED RATHER THAN ASSUMED, because `.segmented` is
  `display: inline-flex` with no wrap: five buttons render **422px** at 1440,
  1280, 1152, 820, 700 and 600, on ONE row, inside its panel, with no page
  overflow and nothing clipped. It was 595 at six. So NO CSS was needed and
  `split-image/style.css` is untouched, at `?v=12` through both changes.
  IT MUST NEVER BE ANSWERED BY EDITING `.segmented` in `assets/toolbox.css`:
  this file already records that what these controls RENDER at is what the
  Social Card's 24-column toolbar grid was derived from, so a global change
  there reaches another tool's layout. A page-local `#splitsGroup` rule is the
  answer if one is ever needed.
  At phone width the labels wrap INSIDE their buttons -- measured, every one
  of the five does at 390 -- which is what `4-Split (Grid)` already did on its
  own: pre-existing, not clipping, and the canvas is `max-width: 900px` there
  anyway.
- `tests/split-image.js` READS THE CANVAS AND NOT THE LAYOUT, and the comment
  at its head says why: the Jenna & Sheinelle text card is the worked example,
  where every layout assertion passed while the drawn card was missing a line.
  It finds the panel edges and the divider by scanning pixels, and it was
  confirmed to BITE by reverting `panelEdges()` to the even arithmetic and
  watching five checks fail. The tool exposes no `window.__card`, which is
  correct: the suite drives the controls exactly as a writer does.
  It is **17** checks, having been 20 while the mirror existed. What came out
  with the mirror was its own three assertions; everything that carries weight
  stayed -- the pixel scan, the 1440/1152 boundaries, the 12px divider, the
  four even layouts unmoved, the square offering exactly one layout, and the
  drop-into-panel check, which always drove `hero` rather than the twin.

## The Help page

- `help/index.html` IS A PAGE OF COPY IN THE LIBRARY SHELL, and nothing more:
  it declares the same three facts every library page does (`data-root`,
  `data-section="help"`) and puts its whole content in a `[data-ui-content]`
  wrapper, which `shell.js` MOVES into the main column in place of the card
  grid. No fork of `shell.js`, `shell.css`, `registry.js` or `search.js` was
  needed and none was made, so the header, sidebar, breadcrumbs and global
  search are the shared ones.
- THE SHELL'S OWN PAGE TITLE IS STILL THERE AND IS HIDDEN VISUALLY, which is
  the one piece of sleight of hand on the page and is written down so it is
  not later read as a bug. `shell.js` writes `<h2 class="ui-title">Help</h2>`
  on every library page; the supplied design puts the welcome band directly
  under the breadcrumb with `How can we help?` as the largest type, and the
  breadcrumb already names the page once. So it is clipped to a pixel rather
  than removed: it stays in the document, in the heading outline and in the
  accessibility tree, which is what a screen reader and `tests/artkit-ui.js`
  both read. Removing it would mean forking the shell for one page.
- THE BANDS FILL THE CONTENT COLUMN AND THE PARAGRAPHS DO NOT, and the brief
  asks for both -- "use the available page width more effectively" and "do not
  stretch long paragraphs across the entire screen". They are not in conflict
  because they are about different boxes: the welcome band, the card row, the
  FAQ rows and the contact band are full-width objects, and `--help-measure`
  (68ch) caps the PROSE inside them. Measured at 1672: the bands are **1362**,
  which is the content column exactly -- and the same 1362 the Social page's
  three-column grid measures, so a band lines up with the cards on the shelf
  next door. The widest paragraph is **608**.
- THE ACCORDION IS A NATIVE `<details>`/`<summary>` WITH NO JAVASCRIPT. The
  keyboard behaviour, the expanded state a screen reader reads and
  find-in-page are the BROWSER'S rather than three listeners and an
  `aria-expanded` to keep in step -- the same reasoning the export `<dialog>`
  already follows in this repository. `shell.css`'s one `:focus-visible` rule
  reaches every summary, so "clear keyboard focus states" needed no rule here.
  `list-style: none`, `display: flex` and the WebKit pseudo-element turn the
  native triangle off; the chevron is a drawn glyph that takes a quarter turn
  on `[open]`, so one mark says which way it goes.
- THE GLYPHS ARE DRAWN INLINE AND ARE NOT FILES. Five of them -- the welcome
  mark, the three card icons and the chevron -- each in the BACK CONTROL'S own
  spec: a 24 viewBox, `fill: none`, `currentColor` at width 2, round caps and
  joins, `aria-hidden`. They are NOT in `assets/artkit/illustrations/`, and
  that is the mechanism rather than tidiness: `tests/artkit-ui.js` counts the
  SVGs in that folder against the registry records naming one, so a sixteenth
  file with no template behind it fails that suite. This was confirmed with
  the user before it was built.
  THEY ARE ICONS AND NOT ILLUSTRATIONS, which is why the welcome mark is 44px
  rather than a 240x200 drawing: the stroke scales with the box, so a large
  one would carry an 8px stroke and read as exactly the cartoon the brief asks
  to avoid. THE SIDEBAR ICONS ARE STILL OUT, waiting on the user's own
  designs; this page adds none and must not be read as reinstating them.
- `assets/artkit/help.css` DECLARES NO NEW COLOUR. Every value is a `--t-*`
  tint, a `--ui-*` token or a measure derived from one, so the page cannot
  drift from the palette the rest of the library is drawn from -- the standing
  rule that the interface and the graphics are two design systems. Three
  numbers are its own and they are the brief's section 9 written once rather
  than per block: `--help-measure` 68ch, `--help-gap` 44px and `--help-rhythm`
  18px. The breakpoints are the SHELL'S (1152, 820) plus one of its own at
  560, and nothing is shrunk: the card row drops three to two to one.
- TWO COLOUR BUGS SHIPPED FOR ONE BUILD AND BOTH WERE SPECIFICITY, recorded
  because the first is invisible to every assertion that reads state rather
  than pixels. `.help a` is **(0,1,1)** and a bare `.help-btn` was **(0,1,0)**,
  so the anchor rule won and the Contact Tyler button drew its label in the
  ink the pill is FILLED with: measured `rgb(21,24,28)` on `rgb(21,24,28)`, a
  black blob with no type in it, and the icon with it since it reads
  `currentColor`. And `.help-who p` (0,2,0) set the dim ink for the whole
  block, so the NAME and the ADDRESS -- the two things somebody is there to
  read -- came back dim. The fixes are structural rather than an escalation:
  the button's selector carries the anchor, and the ROLE took its own class
  instead of the two exceptions fighting `.help-who p`. No `!important`.
  `tests/help.js` measures the button's label against its own fill, which is
  the only kind of check that could have caught it: **1.00:1** with the bug
  put back, **17.81:1** without.
- THE PAGE'S OWN HORIZONTAL OVERFLOW IS ZERO AT EVERY WIDTH, 1672 down to 390,
  and the one thing that had to give was the contact button: its label does
  not wrap, so it rendered **179px** against a **158px** content column at
  390. Below 560 it takes the column's width and lets the label wrap.
  THE SHELL'S OWN OVERFLOW AT THAT WIDTH IS NOT TOUCHED and is recorded here
  rather than fixed from one page's stylesheet: `shell.css` holds the sidebar
  at 180px below 820, which leaves 210px of content, and a library CARD
  overflows by **96px** on the home page and the Social page at 390. That is a
  pre-existing limit of the shared shell. Help is now the only library page
  clean at phone width.
- EVERY INSTRUCTIONAL CLAIM WAS CHECKED AGAINST THE CODE before it was
  written, which the brief asks for in those words -- *"Do not describe
  planned functionality as though it is already available"* -- and the two
  that are most likely to drift into being wrong are stated on the page as
  LIMITS rather than glossed:
  **DUPLICATE AND REORDER EXIST IN TODAY FOOD ONLY.** `assets/carousel.js`
  defaults `features: { duplicate, reorder }` to false and
  `social-templates/food/carousel.js` is the one caller turning them on.
  **ONLY THE FOUR CAROUSEL WORKSPACES SAVE ANYTHING.** `assets/store.js` is
  loaded by exactly four pages; Split image, Trivia, Word, the Tease image
  branding kit and the Challenge calendar save nothing at all.
  `tests/help.js` asserts BOTH AGAINST THE SOURCE and not against the
  sentence, so the suite fails when the APPLICATION moves -- which is when the
  copy needs rewriting, and not before. That is the maintenance rule for this
  page: a claim that cannot be pinned to code does not belong on it.
- THE OTHER ANSWERS AND WHERE THEY COME FROM, so the next reader does not have
  to re-derive them: a Coming soon card is a `<span>` with no href
  (`shell.js`); automatic contrast is gated on `bgChosen()`, so a template's
  own default ground is never judged; the six background FILES are TODAY only
  while Jenna & Sheinelle declares four solid grounds of its own and the
  Commercial Break workspace none, so `ctl-bg` is on two of the four pages and
  the copy must not say "TODAY only" of the FEATURE; `gradientOn()` ends
  `&& !bgOn()`,
  which is why the scrim switches off over a colour and the settings are kept;
  the three picture names on screen are Background image, Inset image and
  Social comment; EVERY tool exports JPG (the calendar's `image/png` is a
  logo-tinting cache, not its download); and the export dialog's own words are
  `subject-yourinitials-YYMMDD` with the date prefilled by `autoTail`.
  SAFE AREAS ARE ANSWERED HONESTLY AND MUST STAY THAT WAY: there is no
  on-screen guide or placement control -- `assets/safe-guides.js` was removed
  by request and only `assets/safe-areas.js` remains -- so the page says the
  templates are COMPOSED to clear the crops and names the Cooking Club lockup
  as the worked example. Do not rewrite that answer into a feature.
- A TEMPLATE OR A FEATURE ADDED LATER ADDS A QUESTION HERE, not a page. The
  five categories are the brief's; a new answer joins one of them, goes in
  `tests/help.js`'s `FAQ` table in the same order, and -- if it makes a claim
  about how the application behaves -- brings a check against the source with
  it.
