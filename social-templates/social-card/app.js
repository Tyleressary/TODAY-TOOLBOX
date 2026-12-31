(() => {
  'use strict';

  const W = 1200;
  const H = 1500;
  const MAX_ZOOM = 3;

  // Export quality, and 1 is not a round-number flourish. Chrome's canvas
  // JPEG encoder subsamples colour 4:2:0 at EVERY quality below 1, and only
  // there writes 4:4:4 -- the JPEG's own sampling factors say so (2x2 1x1 1x1
  // up to 0.99, 1x1 1x1 1x1 at 1). Colour detail is therefore capped no
  // matter how high the quality goes: measured against the canvas it is
  // drawn from, chroma error sits at 35.6 dB at 0.92 and still 36.3 dB at
  // 0.99, then jumps to 54.6 at 1. Inside a bubble the whole error goes
  // 31.9 -> 50.3 dB. That is the difference between a photograph that has
  // been through a lossy pass and one that has not, and it is most visible
  // where colour carries the detail -- skin, lips, eyes. The cost is size:
  // roughly 4.5x, so 180 KB -> 812 KB for a card with one bubble.
  const EXPORT_Q = 1;

  // Circular image bubbles, measured off the supplied reference card at
  // 1200x1500 rather than estimated: outer diameter 433 (a circle fit to the
  // ring gave SD 0.67px), a 5.5px pure white ring, so the visible photo
  // aperture is 422. No shadow -- the background luminance there is flat
  // right up to the ring.
  const BUBBLE_D = 433;
  const BUBBLE_R = BUBBLE_D / 2;
  const BUBBLE_RING = 5.5;
  // Minimum air between two bubbles' rings, so a pair reads as a pair.
  const BUBBLE_GAP = 16;

  // ONE ENGINE, TWO BRANDS. A page sets `window.__brand` before this script
  // runs and every brand-specific value below reads it; with no record at
  // all, each expression is the literal it replaced, which is what leaves
  // the Carousel Builder's canvas a14fcf56d18e9ea3 and its export
  // dadee5dc637029f2 byte-identical. Same technique as emFlags() returning
  // null and alignLeft()'s !isMeme(): guard the READER, never fork the file.
  //
  // What a brand owns is exactly four things -- the faces, the gradient's
  // target palette, the lockup and the meme caption boxes. It owns no
  // geometry: Jenna & Sheinelle's reference sheet is sixteen 1200x1500
  // tiles carrying this card's own placeholder copy, so the layouts are the
  // ones already shipping and are not re-derived.
  const BRAND = window.__brand || {};
  const brandWeight = (block, dflt) => (
    BRAND.weights && BRAND.weights[block] != null ? BRAND.weights[block] : dflt);

  // SPACING IS A PROPERTY OF THE FACE, not of the layout, so a brand sets
  // its own. Measured on the Jenna & Sheinelle reference, this card's
  // TRACKING carries over almost exactly -- solved against the sheet's own
  // line widths it wants 0.0095 on the headline where this card uses 0.01,
  // 0.0349 on the eyebrow against 0.04, -0.025 on the dek against -0.02 --
  // but its WORD SPACE does not: the 0.210em this card adds to a Source
  // Sans 3 space makes a Neulis Neue line about 9% too wide, which is a
  // word a line. A null wordSpace is the face's own advance, which is what
  // the reference measures.
  const brandSpace = (block, tracking, wordSpace) => {
    const o = (BRAND.spacing && BRAND.spacing[block]) || null;
    return { tracking: o && o.tracking != null ? o.tracking : tracking,
             wordSpace: o && 'wordSpace' in o ? o.wordSpace : wordSpace };
  };

  // Canvas-only families, self-hosted. Canvas text must not depend on a
  // runtime font fetch: a fallback face would silently export off-brand type.
  // A brand that names its own family takes responsibility for that itself --
  // Jenna & Sheinelle's Neulis Neue is served by an Adobe Fonts kit, so its
  // page waits on document.fonts before the first render AND before an
  // export, which is the gate that replaces self-hosting's guarantee.
  const SANS = BRAND.sans || "'Source Sans 3 Canvas'";
  const SERIF = BRAND.serif || "'Libre Bodoni Canvas'";

  // Every number below was measured off the supplied Figma reference card at
  // 1200x1500, not estimated. Text box is 1000 wide, centred (the widest
  // headline line's ink spanned 138-1063, i.e. a centred 1000px box).
  const BOX_W = 1000;
  const CENTRE_X = W / 2;
  // The content safe inset the text box already sits in: (1200 - 1000) / 2.
  // Reused as the left edge for left alignment and as the top safe margin,
  // so no new margin is invented.
  const BOX_LEFT = (W - BOX_W) / 2;
  const SAFE_TOP = BOX_LEFT;

  // The quote card's measure is WIDER than the headline's, and that is
  // measured rather than assumed: on the reference card the widest quote line
  // inks 1024px with no quote mark on it, which a 1000px box cannot hold.
  // Greedy wrapping reproduces the reference's four lines for any measure in
  // [1038.1, 1069), so the box is 1040 -- an 80px inset, the roundest number
  // in that window.
  const QUOTE_BOX_W = 1040;

  // In the original bottom-anchored composition the headline may never cross
  // the card's vertical centre. Top and centre placements deliberately work
  // above it, so there the limit is the top safe margin instead.
  const TOP_LIMIT = H / 2;

  // Bubble guard rails.
  //
  // The edge inset is NOT the text box's 100px any more, and deliberately so:
  // that is the text column's inset, while this is "how much room does a
  // 433px disc need to be placeable". With the text centred the two are in
  // conflict. A bubble needs 433 of diameter plus 40 of clearance either
  // side, and centred copy splits the 1500px card into bands that are just
  // too short. Counting legal centres on an 8px grid over a default centred
  // card: at a 100px inset there are ZERO -- the bubble cannot move at all,
  // which reads as it being stuck behind the type. At 80 there are 3 and at
  // 75 there are 4, all in a sliver below. 60 is the largest inset that
  // opens room both above and below (33), and it still keeps the whole ring
  // 60px clear of every edge, so nothing is ever clipped.
  const BUBBLE_EDGE = 60;
  // Air between the ring and any ink -- type or lockup. Measured, and
  // unchanged: a bubble over the lockup's x-range bottoms out at
  // 1417 - 40 - 216.5 = 1160.5, precisely the reference's left-bubble
  // centre, and the design's own dek-to-logo air (GAP_DEK_LOGO 85.5 baseline
  // to top, ~74.5 ink to top) corroborates it from the other side.
  const BUBBLE_CLEAR = 40;

  // Text composition. The original design is horizontally centred and
  // vertically bottom-anchored to the logo, so the horizontal default IS
  // 'center' -- there is no third horizontal state to have. ('original' is
  // still accepted here and renders identically, because the test suite and
  // any saved link may still name it.) Vertically 'original' is the real
  // bottom-anchored composition and is its own state.
  const align = { h: 'center', v: 'original' };

  // Automatic editorial line breaking; off reverts to plain greedy wrapping.
  let typeset = true;
  // A MEME CARD IS CENTRED AND HAS NO SAY IN IT. Every reference centres its
  // captions in their panel, and a strip is fitted to the line's own advance,
  // so Left was a setting with one right answer -- the control is gone and
  // the guard is here, in the one predicate the canvas's drawLines(),
  // textBoxes() and memeStripRects() and the overlay's textAlign all read, so
  // the two engines cannot disagree and a card that arrives carrying 'left'
  // needs no migration. align.h stays in the card's state; a meme card simply
  // does not read it. For every other style the expression is the one it
  // replaced, which is what leaves the recorded hashes where they are.
  // A COMMERCIAL BREAK CARD IS LEFT-SET AND HAS NO SAY IN IT, the same way a
  // meme card is centred and has none: every one of its three blocks hangs
  // off the left edge of a box, and a centred one would float inside it.
  // Guarding the READER rather than writing `align.h` is what means a card
  // arriving with 'center' needs no migration, and for every other style the
  // expression is the one it replaced.
  function alignLeft() {
    return isCbCard() || (!isMeme() && align.h === 'left');
  }
  function placeLimit() { return align.v === 'original' ? TOP_LIMIT : SAFE_TOP; }

  // Three independent typographic controls per style:
  //   tracking  -- extra space between letters, in em
  //   wordSpace -- the TOTAL advance of a space, in em (not an increment)
  //   kerning   -- the font's own pair adjustments, left to the font
  // Canvas letterSpacing lands on the space glyph as well as on letters, so
  // without wordSpace each style's word gaps were decided by its tracking:
  // +4% opened the eyebrow's, -2% pinched the dek's, -1% pinched the serif
  // headline's to 0.15em, where `Serif Headline` ran together. Stating the
  // advance keeps the three controls from moving each other.
  // Type colour. White leads because white is what the card has always been
  // and what the gradient is built to make readable; the other four are the
  // brand's, given exactly as specified. Nothing here is derived or mixed --
  // a preset is the literal hex that lands on the canvas, and the test reads
  // it back off the rendered pixels rather than trusting this table.
  // Body: headline and dek, which always share one colour.
  const TEXT_INKS = [
    { name: 'White', hex: '#ffffff', note: 'the default' },
    { name: 'Charcoal', hex: '#363b43' },
  ];
  // Eyebrow: automatic, or one of two accents. Automatic is null rather than
  // a copy of the body colour, and that is the whole mechanism -- the drawn
  // colour is resolved as `eyebrowInk || ink` at paint time, so an automatic
  // eyebrow cannot fall out of step with the body and an overridden one
  // cannot be quietly overwritten when the body changes.
  const EYEBROW_INKS = [
    { name: 'Automatic', hex: null, note: 'follows the headline' },
    { name: 'Blue', hex: '#2cc4f1' },
    { name: 'Red', hex: '#cc0e00' },
  ];
  // Contrast below this reads as a warning. 3:1 is WCAG's bar for large
  // text, which every block on this card is.
  const INK_MIN_CONTRAST = 3;

  // Held for this card only: switching either must not touch placement, the
  // gradient or anything else, and nothing else may touch them.
  // NULL IS AUTOMATIC, the shape `eyebrowInk` has always had and the one
  // `logoKey` took: the colour is RESOLVED at paint time and never copied
  // into state, so an automatic card cannot fall out of step with what is
  // behind it and a writer's pick cannot be quietly overwritten. A hex means
  // PINNED -- the writer clicked a swatch.
  let ink = null;
  // What the LAST render decided, set beside the contrast note and read by
  // everything that draws type a few lines later in the same pass.
  let inkAuto = null;
  // What automatic resolves to with NO chosen background: the card's own
  // approved colour. The Text card's is charcoal because its ground is the
  // pale `CARD_BG` -- measured off its reference, whose ink is rgb(54,59,67)
  // -- and that is where `blankDoc()` used to write it down as a pin.
  function inkFallback() { return isText() ? TEXT_INKS[1].hex : TEXT_INKS[0].hex; }
  function inkResolved() { return ink || inkAuto || inkFallback(); }
  let eyebrowInk = null;                       // null = automatic
  // THE EYEBROW FOLLOWS THE BODY AND NEEDS NO CASE OF ITS OWN: an automatic
  // body carries it, and a Blue or Red override survives by construction,
  // because this expression has always been the one place the two meet.
  const eyebrowResolved = () => eyebrowInk || inkResolved();

  const EYEBROW = { family: SANS, weight: brandWeight('eyebrow', 900), size: 38,
                    leading: 0.95, ...brandSpace('eyebrow', 0.04, 0.240) };
  const DEK = { family: SANS, weight: brandWeight('dek', 500), size: 50,
                leading: 1.10, ...brandSpace('dek', -0.02, 0.200) };

  // The Quote card's three blocks. Sizes are the TODAY type panel's own --
  // SANS L QUOTE 65/100, SOURCE 38/110, CAPTION 30/110 -- and every one of
  // them was checked against the supplied reference card, which is 1200x1500
  // and therefore measured in canvas pixels directly: four quote lines on
  // baselines 1064 / 1129 / 1194 / 1259, a pitch of exactly 65, so 65px at
  // leading 1.00; the source's baseline at 1318 with a 25px cap height; the
  // caption's at 1367 with a 14px x-height; and the lockup at the headline
  // card's own 1417, untouched.
  //
  // The weights are measured too, not eyeballed. Black at tracking 0.04 puts
  // `FIRST LAST` at 200.8px against the reference's 202, and the caption line
  // at 464.7 against 463; Bold cannot reach either at any plausible spacing
  // (197.5 and 456.8 at best). All three are Black, which is also what the
  // type panel's own samples show. The quote's 0.01 tracking is confirmed the
  // same way: it reproduces all four reference line widths, 0 tracking is
  // narrower than the ink actually measures.
  //
  // A BRAND MAY MOVE THE WEIGHT AND THE FLOOR, and Jenna & Sheinelle does
  // both: its reference sets a short quote in Extra Bold at 90 and a long
  // one in Bold at 60, so the weight travels with the swept size and the
  // floor is 60 rather than 65. `weightAt` is how that is said -- absent,
  // setStyle() reads st.weight and the sweep is the one it always was.
  const QUOTE = { family: SANS, weight: brandWeight('quote', 900),
                  weightAt: BRAND.quoteWeightAt || null,
                  min: (BRAND.quoteMin != null ? BRAND.quoteMin : 65),
                  max: 90, maxLines: 3, leading: 1.00,
                  ...brandSpace('quote', 0.01, 0.210), boxW: QUOTE_BOX_W };
  const SOURCE = { family: SANS, weight: brandWeight('source', 900), size: 38, leading: 1.10,
                   ...brandSpace('source', 0.04, 0.240), boxW: QUOTE_BOX_W };
  const CAPTION = { family: SANS, weight: brandWeight('caption', 900), size: 30, leading: 1.10,
                    ...brandSpace('caption', 0.04, 0.240), boxW: QUOTE_BOX_W };

  // The Text card: a Libre Bodoni display headline over Source Sans 3 body
  // copy. Its headline IS the serif headline style already here, at
  // the panel's 100/114 -- measured on the supplied reference, the headline's
  // line pitch is 111 and the body's is 65, which confirms both specs.
  //
  // The body's spacing is the FACE'S OWN: tracking 0 and a null wordSpace,
  // which wordAdvance() reads as "the font's natural advance". That is not
  // laziness, it is what lets the overlay wrap the body itself -- with
  // letter-spacing and word-spacing both at 0, CSS and the canvas measure the
  // same string the same way, and the body needs that because its paragraphs
  // carry spacing CSS has to reproduce.
  const BODY = { family: SANS, weight: 400, size: 65, min: 52, leading: 1.00,
                 tracking: 0, wordSpace: null, paras: true, rich: true };

  // ---- the body as a LIST ----
  // Four formats of the one block: a paragraph is an item, and the only
  // thing that changes is the marker and the indent it hangs in. `plain` is
  // exactly what the body has always been, and every expression below
  // evaluates to the one it replaced when it is selected -- the same rule
  // emFlags() follows, and what keeps every card made before this one
  // where it was.
  const LIST_STYLES = ['plain', 'bullet', 'number', 'check'];
  // Measured off the supplied bullet reference, which is 1200x1500 and so
  // in canvas pixels, and divided by ITS body size of 45 -- em factors,
  // because the fitting sweep moves the body and the markers have to move
  // with it rather than stranding a 50px gutter under 52px type.
  //
  // The reference locates the block as well as the marker: its item text
  // pens at ~150 and its longest line inks to 1062, which greedy wrapping
  // puts in a measure of 910-955, i.e. a right edge on 1100 -- the card's
  // own margin. So the list sits in the existing 1000px box and the marker
  // column is a gutter INSIDE it, not a hang into the margin.
  const LIST_GUTTER = 50 / 45;     // text pen 150 against the box's left 100
  const MARK_INSET = 11 / 45;      // the disc inks 111, so 11 into the gutter
  const BULLET_D = 10 / 45;        // 111..120
  const MARK_RISE = 13 / 45;       // its centre 13 above the baseline at 499
  // The least air between the widest marker and the text. A disc needs
  // 0.244 + 0.222 + 0.5 = 0.966em and so takes the gutter above, which is
  // what reproduces the reference; `10.` needs more and gets it, the way
  // the Recipe card derives its quantity column from the widest quantity
  // on the card rather than from a number written down twice.
  const MARK_GAP = 0.5;
  // A checkbox is a square on the disc's own centre. 0.40em is 26px against
  // the body's 43px cap at 65 -- present without being the loudest thing on
  // the line, which the brief asks for in those words.
  const BOX_SIDE = 0.40;
  const BOX_STROKE = 0.05;
  const TICK_STROKE = 0.06;
  let listStyle = 'plain';

  // WHERE THE TEXT CARD'S BLOCK SITS between the top margin and the lockup.
  // `'top'` is the design the three supplied references show -- their
  // headline inks at 231 on all three, the short one included, which leaves
  // the white space at the FOOT -- so it is the default and every card made
  // before this one comes back on it.
  //
  // IT IS ITS OWN FIELD AND NOT `align.v`, which is deliberate rather than
  // untidy. `align.v` carries `original | top | center` and describes a
  // BOTTOM-ANCHORED composition: `original` IS the foot and the other two
  // are moves UP. This card is anchored at the HEAD, so the same three words
  // would mean the opposite things here, there would be no value left that
  // means the foot, and a real `'bottom'` would make this file's own
  // recorded warning -- that `align.v` "says the foot as 'original', never
  // as 'bottom'" -- actively misleading.
  // And `align.v` feeds FOUR shared readers: `placeLimit()`, `gradSide()`,
  // `logoDrawTop()` and both other layouts' own shifts. `logoDrawTop()` puts
  // a brand's artwork at the OPPOSITE END from the type, so a text card
  // writing 'center' there would flip Jenna & Sheinelle's lockup to the foot
  // on a card whose copy is still composed against it. Keeping the two
  // apart means not one of those expressions changes and no card saved
  // before this moves under its writer.
  let textPlace = 'top';
  const TEXT_PLACES = ['top', 'center', 'bottom'];
  // 0 at the head, half the slack centred, all of it at the foot. Read in
  // one place, at the end of layoutText().
  function textShiftK() {
    return textPlace === 'center' ? 0.5 : textPlace === 'bottom' ? 1 : 0;
  }

  // A list is a text card's business only. Asked on any other style the
  // answer is no, so nothing a headline or quote card does can reach any of
  // the arithmetic below.
  function listOn() { return isText() && listStyle !== 'plain'; }

  // The marker each item carries, in order, and null where it carries none:
  // an EMPTY item takes no marker and is not counted, so a blank line never
  // shows a stray dot and the numbering skips it rather than spending one.
  function listMarks(paras) {
    let n = 0;
    return paras.map((p) => {
      if (!p.text.trim()) return null;
      n += 1;
      if (listStyle === 'number') return { kind: 'number', text: `${n}.` };
      if (listStyle === 'check') return { kind: 'check', checked: !!p.checked };
      return { kind: 'bullet' };
    });
  }

  // ONE derived number for the marker column, so the marker, the measure,
  // the overlay and the hit target cannot disagree about where the text
  // starts. The widest marker on THIS card drives it, which is what keeps
  // `9.` and `10.` in the same column.
  function listIndent(size, marks) {
    if (!listOn()) return 0;
    let widest = listStyle === 'check' ? BOX_SIDE * size : BULLET_D * size;
    if (listStyle === 'number') {
      widest = 0;
      for (const m of marks) {
        if (!m) continue;
        widest = Math.max(widest, measureLine(m.text, BODY, size));
      }
    }
    return Math.max(LIST_GUTTER * size, MARK_INSET * size + widest + MARK_GAP * size);
  }

  // The body's style with the marker column taken off its left. Memoised by
  // indent: a fresh object each render would re-measure the emphasis faces
  // every frame for a style that has not changed.
  let listStyleCache = null;
  function bodyStyle(indent) {
    if (!indent) return BODY;
    if (!listStyleCache || listStyleCache.boxLeft !== BOX_LEFT + indent) {
      listStyleCache = { ...BODY, boxW: BOX_W - indent, boxLeft: BOX_LEFT + indent };
    }
    return listStyleCache;
  }

  // Measured off the reference, where each card is 130px for 1200 so these
  // are +/- 9: the headline's ink top at 231 on all three text cards -- the
  // short one included, which leaves its white space at the bottom, so the
  // block is top-anchored rather than centred -- the headline's last baseline
  // to the body's first at 112 to 130, and 92 between paragraph baselines
  // against 65 within one.
  // The display headline, in either committed family. The SIZE and LEADING
  // are the panel's -- 100/114 -- whichever face it is set in, so choosing a
  // font changes the face and nothing else about the composition; the floor
  // is the same 85. Each family keeps its own tracking, which is a property
  // of the drawing rather than of the layout.
  const TEXT_HEADS = {
    serif: { label: 'Libre Bodoni', family: SERIF, weight: 700, fixed: 100, min: 85,
             leading: 1.14, tracking: -0.01, wordSpace: 0.210 },
    sans: { label: BRAND.sansLabel || 'Source Sans 3', family: SANS,
            weight: brandWeight('textHead', 900), fixed: 100, min: 85,
            leading: 1.14, ...brandSpace('textHead', 0.01, 0.210) },
  };
  // A BRAND WITH ONE FAMILY HAS NO SERIF ENTRY TO CHOOSE. The text card
  // starts on 'serif' because that is the display face this card was built
  // around -- but TEXT_HEADS.serif carries Libre Bodoni's own weight and
  // tracking, so a brand that sets everything in one family was drawing its
  // text headline at Bold 700 with a serif's tracking while its record
  // asked for Black. Measured: the block reported weight 700 against the
  // 900 the brand names. The font control is already hidden in that case,
  // so nothing could ever have moved it off the wrong entry.
  let textHeadKey = SANS === SERIF ? 'sans' : 'serif';
  function textHeadStyle() { return TEXT_HEADS[textHeadKey]; }

  // What an untouched text headline says, which names the face it is set in.
  // Swapped on a font change only while nothing has been typed -- the same
  // rule the headline card's copy follows.
  const DEFAULT_TEXT_HEAD = {
    serif: 'Use this Display font Libre Bodoni Bold',
    sans: 'Use this Display font Source Sans 3 Black',
  };
  let textPristine = true;

  // The composition starts on the card's own top margin, the same inset a
  // headline card placed Top uses -- measured, its ink top is exactly
  // SAFE_TOP. The reference's text cards ink at 231, which is what the mock
  // measured; matching the rest of the toolbox was asked for instead, and it
  // makes the margins symmetrical for nothing: the type now runs from
  // SAFE_TOP down to TEXT_LOGO_CLEAR above the lockup, and those are the
  // same number.
  const TEXT_TOP = SAFE_TOP;
  const GAP_HEAD_BODY = 120;
  const PARA_EXTRA = 27;
  // The body may come no closer than this to the lockup; past it the card
  // says the copy is too long rather than shrinking the type away.
  const TEXT_LOGO_CLEAR = 100;
  // THE TEXT CARD'S BAND: the top it builds its stack from, and the floor
  // that stack may not cross. Those are the two ends of the room the copy
  // has, and WHICH END THE LOCKUP IS AT decides both of them -- so the band
  // is read off where the artwork ACTUALLY LANDS rather than being written
  // out twice and left to drift.
  //
  // With the mark at the FOOT -- every TODAY card, and this card's own
  // default under any brand -- the two are the expressions they have always
  // been: the card's top margin, and TEXT_LOGO_CLEAR above the reserved box.
  //
  // With the mark at the HEAD -- a brand that puts it at the opposite end
  // from the type, on a card whose block is placed Bottom -- the band is the
  // MIRROR of that: TEXT_LOGO_CLEAR below the artwork, down to the card's
  // own bottom margin. Measured on the Jenna & Sheinelle card, both bands
  // are 1158px tall, 100..1258 and 242..1400, because SAFE_TOP and
  // TEXT_LOGO_CLEAR are the same number and the mark keeps the same
  // LOGO_BOTTOM_MARGIN at either end. So Place MOVES the room and never
  // resizes it, and no copy can fit at one placement and fail at another --
  // which is the property that makes a moving lockup safe here.
  // `drawFloor` is the THIRD value and it is not the same as `floor`.
  // `floor` is what the FITTING tests, and it carries the mark's 100px
  // clearance; `drawFloor` is the line `drawLines()` will not paint past,
  // and it protects the ARTWORK. With the mark at the foot it is the mark's
  // own top -- the expression `drawLines()` already defaults to, so passing
  // it changes nothing -- and with the mark at the HEAD there is no lockup
  // below the copy to protect at all, so it is the canvas.
  // THAT DISTINCTION IS LOAD-BEARING AND WAS FOUND ON SCREEN. The two
  // floors are measured differently on purpose: the fit lands the last
  // line's OWN ink on `floor`, while the draw measures every line against
  // 'Hg', which has a descender the line may not. On a foot-mark card the
  // 100px clearance absorbs that difference; with the band running to the
  // card's own margin there is nothing to absorb it, so a `drawFloor` of
  // `logoRect().y0` silently ate the last line of a Bottom-placed card --
  // drawn 42px short, with the layout reporting nothing hidden and the
  // suite agreeing, because both were reading the layout and not the
  // pixels. `drawLines()`'s own comment said this floor "cannot reach the
  // composed cards"; it could, the moment the band could pass it.
  // HAS THE ARTWORK LEFT THE BOX THE TYPE IS COMPOSED AGAINST? One
  // predicate, read by textBand(), by both bottom-anchored stacks and by
  // their draw floor, so the four cannot disagree about where the mark is.
  // False for every brand that does not move its lockup, which is what
  // makes each of those expressions the literal it replaced.
  function logoMoved() { return logoDrawTop() < logoRect().y0; }

  function textBand() {
    const r = logoRect();
    const drawn = logoDrawTop();
    if (!isText() || !logoMoved()) {
      return { top: TEXT_TOP, floor: r.y0 - TEXT_LOGO_CLEAR, drawFloor: r.y0 };
    }
    return { top: drawn + r.h + TEXT_LOGO_CLEAR, floor: H - SAFE_TOP, drawFloor: H };
  }

  // THE BASELINE A BOTTOM-ANCHORED STACK WALKS UP FROM, and the fix for an
  // empty reserved box. The headline and quote layouts both anchored on
  // `logoRect().y0 - gap`, which is right while the mark sits in that box --
  // and on a brand that puts the artwork at the OPPOSITE END from the type
  // a Bottom-placed card leaves the box empty, so the copy stopped short of
  // the card's own margin with nothing at all beneath it. Measured on the
  // Jenna & Sheinelle cards before this: the headline's dek inked to 1282
  // and the quote's caption to 1313 of 1500, leaving 218px and 187px of
  // nothing. The hole is deeper on that brand than it would be on any other
  // because its mark is 93px tall against this card's 34.
  // THE FLOOR IS `textBand()`'s OWN, so all four styles on such a brand
  // agree on one line rather than each keeping a gap to a mark that is not
  // there. The gap constants are untouched and still mean what they say.
  // THE DESCENT IS 'Hg's AND NOT THE LAST LINE'S OWN INK, for two reasons:
  // it is what drawLines() measures its floor against, so a line placed
  // here can never be refused there; and it does not depend on which glyphs
  // the writer has typed, so the whole stack does not shift when a
  // descender appears on the last line.
  function footBaseline(gap, st, size) {
    const r = logoRect();
    if (!logoMoved()) return r.y0 - gap;
    return H - SAFE_TOP - metrics(st, size).descent;
  }

  // The line drawLines() will not paint past, for those same two stacks.
  // With the mark in its box it is the mark's own top -- the expression
  // drawLines() already defaults to -- and with the mark at the head there
  // is no lockup below the copy to protect, so it is the canvas. Passing
  // the wrong one here is how the text card lost its last line: the stack
  // moves and the floor does not, and every layout assertion still passes.
  function footDrawFloor() { return logoMoved() ? H : logoRect().y0; }
  // THE FLOOR OF THAT BAND, under the name its three readers already use:
  // the fitting sweep, the clip in the renderer and the warning all have to
  // mean the same line, or the card would warn about copy it still drew, or
  // clip copy it said had fitted. The name is KEPT even though it now says
  // the card's own bottom margin on a card whose mark has moved to the head
  // -- a mechanical rename would churn the file and bury the change that
  // matters, which is this repository's standing rule.
  function logoGuard() { return textBand().floor; }

  // THE RESERVED BOX AND THE PAINTED BOX ARE NOT ALWAYS THE SAME ONE.
  // logoRect() is the box the TYPE is composed against, and it stays where
  // it is for every brand -- measured on the Jenna & Sheinelle reference, a
  // bottom-placed card's dek inks to y1340 where this card's own reaches
  // 1331, so both brands set their copy in the same place and moving the
  // reserved box would move the composition with it.
  // What DOES move is the artwork. That reference puts the lockup at the
  // OPPOSITE END from the type -- ink y 55..144 with the copy at the foot,
  // y 1366..1455 with the copy at the head -- so this is DERIVED from Place
  // and is not a control, exactly as memeLogoSide() is derived from where
  // the captions landed. Centre has no end to be opposite to and keeps the
  // foot, which is where every other style's lockup lives.
  function logoDrawTop() {
    // The foot is the DEFAULT composition and `align.v` says so as
    // 'original' -- never as 'bottom', which no default ever holds. Testing
    // for that literal is the bug this comment exists to prevent: it reads
    // correctly and is false on every card nobody has touched. gradSide()
    // draws the same distinction, and for the same reason.
    if (!BRAND.logoOpposite) return logoRect().y0;
    // A TEXT CARD SAYS WHERE ITS BLOCK SITS WITH `textPlace`, NEVER WITH
    // `align.v`, and reading the wrong one here is exactly how this card
    // shipped with its copy drawn straight through the mark. `align.v` never
    // leaves 'original' on a text card -- that is the field's own recorded
    // invariant -- so both tests below fell through and the mark went to the
    // HEAD on every text card this brand made, while the copy went on being
    // built from the head as well. Measured before the fix: the mark inked
    // y49..142 and the copy started at y100, a 42px overlap at every
    // placement, and `text` was the only style of the four that collided.
    // Centre keeps the foot for the reason the next test does: a centred
    // composition has no end to be opposite to.
    if (isText()) {
      return textPlace === 'bottom' ? LOGO_BOTTOM_MARGIN : logoRect().y0;
    }
    if (align.v === 'top' || align.v === 'center') return logoRect().y0;
    return LOGO_BOTTOM_MARGIN;
  }

  // The painted box, for everything that must keep off the MARK rather than
  // off the type's reserved foot: the bubbles and both inset pictures.
  function logoDrawRect() {
    const r = logoRect();
    const y0 = logoDrawTop();
    return { x0: r.x0, x1: r.x1, y0, y1: y0 + r.h, h: r.h };
  }
  // WHERE THE ARTWORK ACTUALLY LANDS, which `logoDrawRect()` cannot answer
  // on its own: a meme card derives its own corner and hands the layout
  // `logoX` / `logoTop`. The draw in render() and the contrast check both
  // read THIS, so the mark can never be judged against a box it is not in.
  function logoMarkRect(l) {
    const r = logoRect();
    const own = l && l.logoX != null;
    const x0 = own ? l.logoX : r.x0;
    const y0 = own ? l.logoTop : logoDrawTop();
    const h = (l && l.logoH) || r.h;
    return { x0, x1: x0 + LOGO_WIDTH, y0, y1: y0 + h, h };
  }
  // ONE background for every style: the pale blue the headline and quote
  // cards show with no photo on them. The text card was built on the
  // reference's cream (#fff6ea) and was moved onto this by request, so that
  // a carousel of mixed cards reads as one set. Named, because the later
  // background-colour phase extends here, and shared, because a second
  // constant is a second thing to keep in step.
  const CARD_BG = '#c9edfa';

  // Two headline styles. The sans one auto-sizes 90..65 under the rule in
  // chooseLayout(); the serif one is pinned at the size its Figma panel
  // specifies, so copy that will not fit warns rather than being resized.
  //
  // gapEye / gapDek are baseline-to-baseline, so they cannot simply be shared:
  // the reference's 77 and 72.5 were measured against a 65px Source Sans
  // headline whose caps rise 43px, and Libre Bodoni's rise 76px at 100px, so
  // reusing them runs the headline straight into the eyebrow. The serif values
  // below are set to reproduce the reference's *visual* clearances exactly --
  // 34px from the eyebrow's baseline to the headline's cap top, and 22.5px
  // from the headline's descender to the dek's cap top -- against measured
  // Bodoni metrics (cap 76, descender 33 at 100px; dek ascent 36 at 50px).
  const HEAD_STYLES = {
    sans: { label: BRAND.sansLabel || 'Source Sans 3', family: SANS,
            weight: brandWeight('head', 900), weightAt: BRAND.headWeightAt || null,
            min: 65, max: 90, leading: 1.00, ...brandSpace('head', 0.01, 0.210),
            gapEye: 77, gapDek: 72.5 },
    // fixed is the design size; min is only reached when no acceptable
    // composition exists at 100px -- see chooseLayout().
    serif: { label: 'Libre Bodoni', family: SERIF, weight: 700,
             fixed: 100, min: 85, leading: 1.14, tracking: -0.01, wordSpace: 0.210,
             gapEye: 110, gapDek: 91.5 },
  };
  let headKey = 'sans';
  function headStyle() { return HEAD_STYLES[headKey]; }

  // Placeholder copy that describes the face it is set in. Swapped when the
  // font changes, but only while the headline is still untouched: the moment
  // anything is typed it is the user's copy and is never overwritten.
  const DEFAULT_HEAD = {
    sans: 'Use Source Sans 3 Black at 65pt for Long Headlines and Keep Extended '
        + 'Headline Treatments Within Four Lines Maximum',
    serif: 'A Serif Headline Set in Libre Bodoni',
  };
  let headPristine = true;

  // The reference's own copy, which is what a new Quote card starts from.
  // The source is stored in its typed case and drawn in caps, the way the
  // eyebrow is, so the field stays editable as ordinary text.
  const DEFAULT_QUOTE = {
    quote: '\u201cAlways use Source Sans 3 Black at 65 point for longer quotes '
         + 'that need more emphasis and keep text readable across all layouts.\u201d',
    source: 'First Last',
    caption: 'Explanatory caption can go here',
  };

  // Which card this is. The engine stays ONE renderer: a card style chooses a
  // layout and a set of editable blocks, never a second canvas, a second
  // overlay or a second export path. Everything under the layout --
  // background, gradient, logo, colour, contrast note, export -- is shared and
  // knows nothing about it.
  // THE WORKSPACE'S FIRST STYLE IS THE ONE IT OPENS ON. A brand record may
  // offer a style list that does not include the headline card at all --
  // Franchises offers Commercial Break alone -- and the rail would then show
  // one style's panel over another style's card. With no record the
  // expression is the literal it replaced.
  let cardStyle = (BRAND.styles && BRAND.styles[0] && BRAND.styles[0].key) || 'headline';
  const isQuote = () => cardStyle === 'quote';
  const isText = () => cardStyle === 'text';
  const isMeme = () => cardStyle === 'meme';
  const isCommercial = () => cardStyle === 'commercial';
  // Commercial Break's SECOND card type. The key is `cbquote` and not
  // `quote`, which already belongs to the TODAY quote card -- two different
  // layouts in one engine, so two keys. The label the team sees is "Quote"
  // on this workspace and the TODAY card is not offered here at all, so
  // there is nothing to confuse on screen.
  const isCbQuote = () => cardStyle === 'cbquote';
  // Commercial Break's THIRD card type, the engagement card that closes a
  // carousel: a statement in a white panel over an offset coloured rectangle,
  // with a fixed call to action under it. Text only -- it takes no
  // photograph at all, which is the one thing that sets its controls apart
  // from the other two.
  const isCbDiscussion = () => cardStyle === 'cbdiscussion';
  // The three Commercial Break card types together, for the readers that
  // treat them alike -- the left setting, no scrim, the preset's colours
  // and the proofreader's register. Adding a style HERE is what carries
  // `alignLeft()`, `gradientOn()`, `judged()`, `guardedStyle()` and
  // `headlineCard()`, every one of which already reads the predicate rather
  // than the key: guard the reader, never fork the file.
  const isCbCard = () => isCommercial() || isCbQuote() || isCbDiscussion();

  /* ---------- the MEME card ---------- */

  // A fourth LAYOUT in the one engine, never a second editor: a meme card is
  // panels that hold photographs, and captions that sit in white strips over
  // them. Every number here is measured off the six supplied references,
  // which are 1200x1500 and so already in canvas pixels.
  //
  // PANELS ARE EXACT EQUAL DIVISIONS of the full canvas -- no gutters, no
  // outer margin, no borders. Found by scanning rows 5/1495 and columns
  // 5/1195 of each reference for a change of colour: one seam at x=600 for
  // the side-by-side pair, one at y=750 for the stacked pair, y=500/1000 for
  // the three, and both for the grid. So an arrangement is a column count
  // and a row count, and the rects come out of division -- there is not one
  // literal panel coordinate in this file.
  const MEME_LAYOUTS = {
    single:   { name: 'Single panel',     cols: 1, rows: 1 },
    twoV:     { name: 'Two vertical',     cols: 2, rows: 1 },
    twoH:     { name: 'Two horizontal',   cols: 1, rows: 2 },
    threeH:   { name: 'Three horizontal', cols: 1, rows: 3 },
    fourGrid: { name: 'Four grid',        cols: 2, rows: 2 },
    textOnly: { name: 'Text only',        cols: 0, rows: 0 },
  };
  const MEME_ORDER = ['single', 'twoV', 'twoH', 'threeH', 'fourGrid', 'textOnly'];
  // Four panels is the most any arrangement shows, and the slots are KEPT for
  // the arrangements that show fewer: 4 -> 1 -> 4 brings the photographs and
  // the captions back, so a layout change can never discard work and there is
  // nothing to confirm before one.
  const MEME_SLOTS = 4;
  // The fifth caption is the CARD's own, centred across the whole card and
  // straddling the seams. Four of the six references use it INSTEAD of a
  // caption per panel, and MEME 2 BOX H and MEME caption 2 are the same two
  // panels with one treatment each -- which is what says the treatment is
  // orthogonal to the arrangement rather than part of it. Both ship.
  const MEME_CENTRE = 4;
  const CARD_RECT = { x: 0, y: 0, w: W, h: H };

  // THE WHITE STRIP. Measured on MEME, whose centre caption runs to two
  // lines: the line ink is 693..741 and 755..803, so a pitch of 62 at
  // leading 1.00, and the white runs 688..819 unbroken. Equal strips at that
  // pitch are 70 tall and OVERLAP BY 8 -- which is what makes both lines
  // carry the same 5px above the ink and 16 below. That asymmetry is the
  // Food card's finding exactly: the box is the FACE's own ink band, never
  // the line's, so a line with no descender leaves its slack at the bottom.
  //
  //   box height = band + 2 x PAD_Y, the band measured off the real face
  //   box width  = the line's ADVANCE + 2 x PAD_X -- padding on the advance
  //                and never on the ink, because an `a` and an `M` have
  //                different side bearings and always will
  //
  // PAD_X is 13.5/62 on the centre caption and 9.25/42 on the panel caption,
  // which agree to 1%; PAD_Y is 5/62. Both are em factors, so a caption the
  // fitting sweep has stepped down keeps its proportions rather than being
  // stranded in padding sized for type it is no longer set in.
  const MEME_PAD_X = 0.22;
  const MEME_PAD_Y = 0.08;

  // Measured against the real face, the reference's centre caption inks at
  // 62px and its panel caption at 42. What SHIPS is 65 and 45. The mock's own
  // type measures about 4.5% tighter than the face -- already recorded for
  // the Text card, whose 100pt headline inks narrow in its mock by the same
  // amount -- and 65/45 are sizes the toolbox already sets. The VERTICAL
  // arithmetic confirms it independently and without that correction: at
  // PAD_Y 0.08 over a 0.95em band a box is 1.11em tall, and the panel
  // caption's measured 50px box solves to exactly 45.
  //
  // Tracking is 0 and wordSpace null -- the face's own advance -- which is
  // not laziness but what lets the overlay WRAP ITSELF, the way the text
  // card's body does. CSS and the canvas then break the same string the same
  // way, which is what keeps the caret on the glyphs and what lets a caption
  // carry the writer's own line breaks.
  const MEME_CAP = { family: SANS, weight: brandWeight('memeCap', 900),
                     leading: 1.00, tracking: 0,
                     wordSpace: null, rich: true, paras: true };
  const MEME_CENTRE_SPEC = { size: 65, min: 50 };
  const MEME_PANEL_SPEC = { size: 45, min: 34 };

  // A panel caption's box bottom sits 20px above its panel's own bottom edge
  // (measured 479 against a 500 seam, and 1479 against the card's 1500), and
  // its measure is the panel inset by a twelfth of its width each side --
  // which IS the card's own 100px margin on a full-width panel and the same
  // proportion on a 600px one, so no per-arrangement number is written down.
  const MEME_EDGE = 20;
  const MEME_SIDE = 1 / 12;

  // The type is the Charcoal already here; the reference reads (54,58,67)
  // against this (54,59,67), which is JPEG. It is deliberately NOT the card's
  // own ink -- a caption is charcoal on a white strip whatever else the card
  // is set in, which is why the Text colour control stays off a meme card.
  const MEME_INK = '#363b43';

  // A CAPTION'S INK FOLLOWS ITS OWN STRIP, measured rather than listed. The
  // strip was White or Yellow, and charcoal reads on both; a brand may fill
  // it with anything -- Jenna & Sheinelle offers White plus its four
  // gradient colours, and charcoal on Plum #734A70 is 2.0:1, which is not a
  // caption anyone can read. So the ink is whichever of charcoal and white
  // has the better contrast against the fill the canvas ACTUALLY paints,
  // which keeps the choice correct for a colour nobody has added yet.
  function memeBoxInk(hex) {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const l = relLum(rgb);
    const onDark = (1.05) / (l + 0.05);          // white over it
    const onLight = (l + 0.05) / (relLum([0x36, 0x3b, 0x43]) + 0.05);
    return onDark > onLight ? '#ffffff' : MEME_INK;
  }
  // White, and the yellow the published Andy Cohen conversation card uses to
  // tell its two speakers apart, measured off that card at (242,206,50).
  function memeBoxOf(c) {
    return MEME_BOXES.find((x) => x.key === (c && c.box)) || MEME_BOXES[0];
  }
  const MEME_BOXES = BRAND.memeBoxes || [
    { key: 'white', name: 'White', hex: '#ffffff' },
    { key: 'yellow', name: 'Yellow', hex: '#f2ce32' },
  ];

  // THE LOCKUP MOVES, and it has to. Four references put it bottom-centre in
  // white, where the headline card already draws it; the two with a caption
  // per panel -- and the published Andy Cohen card -- put it TOP-LEFT,
  // because the bottom panel's caption is already sitting where it would go.
  // So the position is DERIVED, bottom unless a visible caption would collide
  // with it, with an override for the writer who wants the other. Measured
  // off MEME caption 3 the top-left lockup's ink runs x 43..291, y 39..72 --
  // the same 247x34 the card already draws, at (43, 39). That mock's own
  // bottom-centre lockup sits 2.5px left of the card's centre, so these
  // carry about two pixels of slop.
  const MEME_LOGO_X = 43;
  const MEME_LOGO_Y = 39;
  const MEME_LOGO_CLEAR = 20;

  // The references' own copy, which is what a blank Meme card starts from.
  const DEFAULT_MEME = {
    // The centre caption's two lines are the reference's OWN break, carried
    // as two paragraphs: greedy wrapping at the card's 1000px measure sets
    // `this is meme center text and it’s` on the first line, which is what
    // says the mock's break is the designer's and not the measure's.
    centre: '<div>this is meme center text</div>'
          + '<div>and it’s all lower case</div>',
    panel: (i) => `This is your caption text line ${i + 1}`,
  };

  let memeLayout = 'single';
  // The template's captions are swapped for the arrangement's own defaults
  // only while nothing has been typed into any of them -- the same rule
  // headPristine and textPristine follow for their template copy.
  let memePristine = true;
  const memePanels = [null, null, null, null];
  // One record per caption: the four panels and the card's own. `y` is null
  // until the writer drags it and is then a FRACTION of its rect, so a
  // caption stays where it was put when the arrangement resizes the panel
  // under it.
  const memeCaps = [];
  for (let i = 0; i <= MEME_CENTRE; i++) {
    memeCaps.push({ shown: i === MEME_CENTRE, place: i === MEME_CENTRE ? 'center' : 'bottom',
                    box: 'white' });
  }
  // A panel is FIXED -- it is the arrangement, not a frame the writer places
  // -- so there is no second editing mode here and no adjust flag to keep in
  // step. A drag inside a panel pans the photograph under the pointer, which
  // is the Cover card's rule for exactly the same reason.
  let memeSel = -1;          // the selected panel, -1 for none
  let memeDropAt = -1;       // the panel a dragged file would land in

  function memeDef(key) { return MEME_LAYOUTS[key || memeLayout] || MEME_LAYOUTS.single; }
  function memeCount(key) { const d = memeDef(key); return d.cols * d.rows; }
  function memeRects(key) {
    const d = memeDef(key);
    const out = [];
    for (let r = 0; r < d.rows; r++) {
      for (let c = 0; c < d.cols; c++) {
        out.push({ x: c * W / d.cols, y: r * H / d.rows, w: W / d.cols, h: H / d.rows });
      }
    }
    return out;
  }
  // Which rect a caption belongs to. The centre caption's rect is the whole
  // card, which is the only thing that makes it a special case: every rule
  // below -- the measure, the three placements, the drag, the fitting -- is
  // the one rule, applied to a rect.
  function memeCapRect(i) {
    return i === MEME_CENTRE ? CARD_RECT : (memeRects()[i] || CARD_RECT);
  }
  function memeSpec(i) { return i === MEME_CENTRE ? MEME_CENTRE_SPEC : MEME_PANEL_SPEC; }
  // What a blank card of each arrangement starts as, and the references
  // decide it: a STACKED arrangement opens with a caption per panel, which
  // is MEME caption 2, MEME caption 3 and the published conversation
  // graphics; everything else opens with the card's own centred caption,
  // which is MEME, MEME 2 BOX V and MEME 4 BOX. The one reference that
  // disagrees with its own geometry is MEME 2 BOX H -- the same two stacked
  // panels as MEME caption 2, carrying the centred caption instead -- and
  // that card is one click away.
  //
  // Side by side the panels are 600 wide, so a caption of any length wraps
  // in them; the centred caption has the whole card and does not. That is
  // the same answer arrived at from the other direction.
  //
  // Applied to a blank card and re-applied on an arrangement change only
  // while memePristine holds, the same rule the headline and text cards
  // follow for their own template copy.
  function memeCapDefault(i, key) {
    const d = memeDef(key);
    const perPanel = d.cols === 1 && d.rows > 1;
    const centre = i === MEME_CENTRE;
    return { shown: centre ? !perPanel : (perPanel && i < memeCount(key)),
             place: centre ? 'center' : 'bottom', box: 'white' };
  }
  function memeDefaultCaps(key) {
    const out = [];
    for (let i = 0; i <= MEME_CENTRE; i++) out.push(memeCapDefault(i, key));
    return out;
  }
  function memeDefaultText(key) {
    const out = {};
    for (let i = 0; i < MEME_SLOTS; i++) {
      out[MEME_KEYS[i]] = memeCapDefault(i, key).shown ? DEFAULT_MEME.panel(i) : '';
    }
    out[MEME_KEYS[MEME_CENTRE]] = memeCapDefault(MEME_CENTRE, key).shown
      ? DEFAULT_MEME.centre : '';
    return out;
  }
  const MEME_KEYS = ['meme0', 'meme1', 'meme2', 'meme3', 'memeCentre'];

  function memeLive(i) {
    if (!memeCaps[i] || !memeCaps[i].shown) return false;
    return i === MEME_CENTRE || i < memeCount();
  }

  // Bottom-anchored gaps, measured from the reference.
  // Back-solved from the reference's two most reliable baselines: headline
  // line 4 has no descenders so its ink bottom (1204) is exactly its baseline,
  // and the all-caps eyebrow's is 932.
  // A brand's lockup is its own artwork at its own size. Jenna & Sheinelle's
  // is a stacked two-line mark drawn 203 wide -- measured off its reference
  // sheet, where the ink spans x 498..700, centred on the card's own axis --
  // against this one's 247x34 bar. logoRect() derives the height from the
  // file's own aspect either way, so no lockup is ever stretched.
  const LOGO_BOTTOM_MARGIN = BRAND.logoMargin != null ? BRAND.logoMargin : 49;
  const LOGO_WIDTH = BRAND.logoWidth || 247;   // logo renders 247 x 34
  const GAP_DEK_LOGO = 85.5;       // dek last baseline -> logo top
                                   // (independent of the headline's face)

  // The quote card's stack, baseline to baseline, off the same reference:
  // the quote's last line to the source 59, the source to the caption 49, and
  // the lowest visible block to the lockup's top 50. A hidden block hands its
  // position to the one above it, which is exactly what the headline card does
  // when the dek is switched off.
  const GAP_QUOTE_SOURCE = 59;
  const GAP_SOURCE_CAPTION = 49;
  const GAP_QUOTE_LOGO = 50;

  // Gradient, decomposed from the reference: it begins 47.5% down and reaches
  // the image's own colour pulled 70% toward --gray-600 at the bottom.
  // Three knobs only. Strength drives how far the colour is pulled toward the
  // brand neutral and how opaque it gets; height is how far up the card it
  // reaches. The easing exponent is fixed at the 1.15 the reference measures.
  const SOFTNESS = 1.15;
  const GRAD_DEFAULTS = Object.assign(
    { strength: 0.70, height: 0.525 }, BRAND.gradDefaults || {});

  // A BRAND MAY NAME ITS OWN RAMP TARGETS, as swatches the writer picks
  // between. `grad.swatch` is a key into this list and rides in getState()
  // for nothing, because the whole grad object is spread into the state --
  // so it reaches the thumbnail, the saved series and signature() with no
  // plumbing of its own. With no list the control is not built and every
  // expression below is the one it replaced.
  const SWATCHES = BRAND.swatches || null;
  function swatchRGB() {
    const hit = SWATCHES && (SWATCHES.find((x) => x.key === grad.swatch) || SWATCHES[0]);
    const hex = hit ? hit.hex : '#000000';
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }

  function gradStart() { return 1 - grad.height; }
  function gradNeutralise() { return grad.strength; }
  function gradOpacity() { return Math.min(1, 0.55 + 0.65 * grad.strength); }

  // Which edge the scrim sits against, and it is deliberately NOT a control
  // of its own: the gradient exists to put contrast behind the type, so it
  // belongs wherever Place has put the type. Bottom -- the original
  // composition -- keeps the reference's bottom-up ramp untouched, Top
  // mirrors it, and centred text has no edge to anchor a scrim to, so there
  // is none: a band across the middle would darken the whole frame.
  function gradSide() {
    if (align.v === 'top') return 'top';
    if (align.v === 'center') return 'none';
    return 'bottom';
  }

  // The checkbox stays the user's own preference; this is whether anything
  // is actually drawn. Both have to be true.
  // A text card is set on the flat background: no photo, and therefore no
  // scrim. One test here rather than at each call site.
  // A SUPPLIED BACKGROUND TAKES NO SCRIM. The approved artwork keeps its own
  // appearance, which is the brief's own requirement, and guarding the READER
  // here is what makes the CONTROLS follow for nothing: `syncGradientEnabled()`
  // already derives the checkbox and both sliders from this one answer. The
  // writer's `grad` settings are kept in state untouched, so a photograph
  // coming back restores them.
  function gradientOn() {
    return !isText() && !isMeme() && !isCbCard() && !bgOn()
      && shown.gradient && gradSide() !== 'none';
  }
  const NEUTRAL = [0x36, 0x3b, 0x43]; // --gray-600

  // ONE GRADIENT COLOUR FOR THE WHOLE APPLICATION, which replaces a base
  // that used to come from the photograph (Auto) or from an eyedropper.
  // Both controls were removed by request; this is the colour that was
  // left, not a new one.
  //
  // It is --blue-200, the card's own ground, and that is the WHOLE REASON
  // this value and no other: with no photograph on it the card already
  // blended its scrim from exactly this, so the reference design -- the one
  // whose canvas hashes a14fcf56d18e9ea3 and whose export hashes
  // dadee5dc637029f2 -- is byte-identical before and after the change.
  // Measured at the design's own 0.70: rgb(98,112,122), the same number the
  // suite has always asserted.
  //
  // What DID change is a card carrying a photograph: its scrim is this cool
  // grey now rather than one sampled from the picture. That was the point
  // of the request -- one approved colour everywhere -- and it is the only
  // visible consequence of the removal.
  const GRAD_BASE = [0xc9, 0xed, 0xfa];
  // Where the dense end goes at full Strength, and why there are two of
  // them. The scrim's colour used to stop at --gray-600 whatever the slider
  // said, so the control had no authority at its top: measured on the
  // default card, white over the headline band reads 1.63:1 at the design's
  // 0.70 and only 1.84:1 at 1.00, and the card's foot went no darker than
  // rgb(54,59,67). The target now deepens past the design's own strength.
  //
  // The PIVOT is the whole shape of it. At and below 0.70 -- the strength
  // the reference card is drawn at -- the target is --gray-600 exactly, so
  // the default card, every look already made and the recorded hashes are
  // untouched; the new range is added where there was none. Above it the
  // target travels to --gray-800. gradOpacity() already reaches 1 at about
  // 0.69, so past the pivot it is only the colour that deepens, which is
  // what "darker" needs: no opacity curve is touched.
  // Near-black rather than a deeper charcoal, because the foot of the card is
  // where the scrim has all of its density: at full strength the alpha there
  // is already 1, so this colour IS the bottom edge.
  const NEUTRAL_DEEP = [0x0b, 0x0d, 0x10];
  const GRAD_PIVOT = 0.70;

  // The ramp's shape also eases past the pivot, and that is the half of this
  // that reaches the TYPE. Colour alone barely moves the headline's own
  // backdrop -- the scrim is thin that high up, so a near-black foot takes
  // the first line from 2.4:1 to only about 2.6:1. Easing the exponent from
  // the reference's 1.15 toward 0.9 brings the density up the band instead of
  // piling it at the bottom, and the same line reads about 3.3:1. Below the
  // pivot this returns SOFTNESS itself, so the expression drawGradient()
  // evaluates is the identical one and the reference card cannot move.
  const SOFTNESS_DEEP = 0.9;

  // A brand ramp's own two numbers, measured off the Jenna & Sheinelle
  // reference and used only when a brand supplies swatches -- see
  // drawGradient(), where they are derived.
  const BRAND_RAMP = 0.42;
  const BRAND_SOFT = 0.6;

  function gradDeep() {
    return Math.max(0, (grad.strength - GRAD_PIVOT) / (1 - GRAD_PIVOT));
  }

  function gradNeutral() {
    // A BRAND'S DEEP END IS ITS OWN COLOUR, not this one's near-black. The
    // pivot exists because --gray-600 ran out of authority at the top of the
    // slider; a swatch does not, and the Jenna & Sheinelle reference wants
    // the foot of the card to be the PURE swatch (measured rgb(196,103,147)
    // against Rose #C46693), which is exactly what Strength 1 gives when the
    // target is the swatch itself. Pulling it toward black past 0.70 would
    // put a different colour on the card than the one the writer picked.
    if (SWATCHES) return swatchRGB();
    if (grad.strength <= GRAD_PIVOT) return NEUTRAL;
    const t = gradDeep();
    return NEUTRAL.map((c, i) => c + (NEUTRAL_DEEP[i] - c) * t);
  }

  function gradSoftness() {
    // Same reason: the easing eases past the pivot to bring density UP a
    // grey band. A brand ramp already reaches its full colour, so it keeps
    // the reference's own 1.15 at every strength.
    if (SWATCHES) return SOFTNESS;
    if (grad.strength <= GRAD_PIVOT) return SOFTNESS;
    return SOFTNESS + (SOFTNESS_DEEP - SOFTNESS) * gradDeep();
  }

  // Emphasis, as the four faces a rich block can be set in, indexed by the
  // per-character flag: 1 is bold, 2 is italic.
  const EM_BOLD = 1;
  const EM_ITALIC = 2;
  // HIGHLIGHT, the Commercial Break quote card's third emphasis. A bit like
  // the other two, so it rides in the same per-character flags through
  // wrap(), breakOps(), sliceLines(), sliceFlags() and the hang with no
  // change to any of them. It is the one emphasis that does NOT change the
  // FACE -- it paints a rectangle behind the words -- so every face lookup
  // masks it off with EM_FACE and the advances are identical to the same
  // text unhighlighted. That is what keeps wrapping, measuring and the
  // caret exactly where they were.
  const EM_MARK = 4;
  const EM_FACE = EM_BOLD | EM_ITALIC;

  // What the committed faces actually hold, which is what Emphasis is allowed
  // to ask for. Source Sans 3 is here twice over -- a variable roman and a
  // variable italic, 200-900 each -- and Libre Bodoni as a roman only,
  // 400-700.
  //
  // Both halves of this matter on a card whose type is already heavy. Bold as
  // a flat 700 would set a Black headline LIGHTER than its own 900, and an
  // italic Bodoni does not exist, so asking the canvas for one gets a slant
  // the engine drew rather than a face the designer cut. So bold is the
  // heaviest weight at or above 700 that the family has, never below the
  // block's own, and italic is offered only where there is an italic file.
  // Where neither can move, the button says so by being disabled.
  // What the repository actually HOLDS for each family, which is what the
  // Emphasis buttons are allowed to ask for. A brand says its own, because
  // what its kit serves is a fact about the kit: Neulis Neue arrives from
  // Adobe Fonts as 400 and 700 with italics, so Bold on a 700 block is
  // refused there exactly as it is on a Black headline here.
  const FACES = {};
  FACES[SANS] = { maxWeight: BRAND.sansMaxWeight || 900,
                  italic: BRAND.sansItalic !== undefined ? BRAND.sansItalic : true };
  FACES[SERIF] = { maxWeight: 700, italic: false };
  function faceOf(st) { return FACES[st.family] || { maxWeight: 700, italic: false }; }
  function boldWeight(st) { return Math.min(faceOf(st).maxWeight, Math.max(st.weight, 700)); }
  function canBold(st) { return boldWeight(st) > st.weight; }
  function canItalic(st) { return !!faceOf(st).italic; }

  function emVariants(st) {
    const bold = { ...st, weight: boldWeight(st) };
    const slope = canItalic(st) ? { italic: true } : {};
    return [st, bold, { ...st, ...slope }, { ...bold, ...slope }];
  }

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const uploadRow = document.getElementById('uploadRow');
  const stage = document.getElementById('stage');
  const EDIT = {
    eyebrow: document.getElementById('edEyebrow'),
    headline: document.getElementById('edHeadline'),
    dek: document.getElementById('edDek'),
    textHead: document.getElementById('edTextHead'),
    body: document.getElementById('edBody'),
    quote: document.getElementById('edQuote'),
    source: document.getElementById('edSource'),
    caption: document.getElementById('edCaption'),
    // The meme captions: four panel slots and the card's own. A fixed POOL
    // of ids, because the engine binds ids and never a layout; which of them
    // a card shows is the layout's business.
    cbEyebrow: document.getElementById('edCbEyebrow'),
    cbTitle: document.getElementById('edCbTitle'),
    cbHead: document.getElementById('edCbHead'),
    cbqEyebrow: document.getElementById('edCbqEyebrow'),
    cbqQuote: document.getElementById('edCbqQuote'),
    cbdHead: document.getElementById('edCbdHead'),
    cbdCta: document.getElementById('edCbdCta'),
    meme0: document.getElementById('edMeme0'),
    meme1: document.getElementById('edMeme1'),
    meme2: document.getElementById('edMeme2'),
    meme3: document.getElementById('edMeme3'),
    memeCentre: document.getElementById('edMemeCentre'),
  };
  const MEME_EDIT = [EDIT.meme0, EDIT.meme1, EDIT.meme2, EDIT.meme3, EDIT.memeCentre];
  function memeCapEl(i) { return MEME_EDIT[i]; }
  const fontSelect = document.getElementById('fontSelect');
  const listSelect = document.getElementById('listSelect');
  const alignXGroup = document.getElementById('alignX');
  const alignYGroup = document.getElementById('alignY');
  const textPlaceGroup = document.getElementById('textPlaceY');
  // The editorial line-breaking pass has no control any more: it is gated on
  // a genuine fault -- a one-word last line under 45% of the longest, or any
  // last line under 30% -- and does nothing at all otherwise, so switching it
  // off only ever bought a widow. The element may be absent; everything that
  // touched it checks.
  const typesetToggle = document.getElementById('typesetToggle');
  const gradToggle = document.getElementById('gradToggle');
  const colourLabel = document.getElementById('colourLabel');
  const strengthRange = document.getElementById('gradStrength');
  const heightRange = document.getElementById('gradHeight');
  const eyebrowToggle = document.getElementById('eyebrowToggle');
  const dekToggle = document.getElementById('dekToggle');
  const sizeNote = document.getElementById('sizeNote');
  const inkNote = document.getElementById('inkNote');
  const inkRow = document.getElementById('inkRow');
  const eyebrowRow = document.getElementById('eyebrowRow');
  const logoRow = document.getElementById('logoRow');
  const bgRow = document.getElementById('bgRow');
  const bubbleNote = document.getElementById('bubbleNote');
  const bubbleRow = document.getElementById('bubbleRow');
  const bubbleLayer = document.getElementById('bubbleLayer');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const filenameInput = document.getElementById('filename');
  const downloadBtn = document.getElementById('downloadBtn');

  // THE COMMERCIAL BREAK PALETTE, which is the brand's own four plus white.
  // It is declared HERE, above the state that reads it, rather than beside
  // the layout's geometry: a `const` is unreachable until it is evaluated,
  // and with the palette further down the page threw on load and the
  // workspace never started.
  const CB_BG = '#424ca7';       // measured rgb(66,75,166) on both examples
  const CB_CORAL = '#ff7059';
  const CB_YELLOW = '#ffe477';
  const CB_CREAM = '#fff4dd';  // the brief's fourth, kept for a fourth preset
  const CB_WHITE = '#ffffff';

  // THREE APPROVED COMBINATIONS AND NOTHING ELSE, which is what the colour
  // controls that shipped here and came out were waiting for. Measured off
  // the two supplied references, which are the SAME four swatches
  // rearranged -- scanning them for runs of colour gives #ffe577, #fe7058
  // and #424ba6, i.e. these constants after JPEG rounding -- and whose
  // geometry is identical to the pixel: the coloured box runs y190..356 and
  // the photograph starts at 278, exactly as the first reference does.
  // So a preset is five colours and a lockup, and NOT a layout.
  //
  // Blue's values are the literals this file held before the presets
  // existed, and Blue is the default, which is what leaves
  // `ef17d37029fa3c40` / `78b6084204a6116b` byte-identical.
  //
  // The LOCKUP is the one part that cannot be recoloured in code, because
  // it is artwork: the references show it flat, entirely blue on the yellow
  // card and entirely white on the coral one, and the files supplied for
  // them are exactly that. assets/franchises/build-logo.py writes all three
  // from source/ at one size.
  // THE QUOTE CARD SHARES ALL BUT ONE OF THESE, which is why it added one
  // field and not a second table. Measured off its own three references:
  // its ground is `bg`, its eyebrow BOX is `box` and its inset border is
  // `bg` again -- the same three values the Title card already names. Only
  // the eyebrow's INK differs, and only on Coral, where the Title card sets
  // coral on yellow and the Quote card's reference sets BLUE on yellow. So
  // `qEyebrow` is that one value, equal to `eyebrow` on the other two.
  const CB_PRESETS = [
    { key: 'blue', name: 'Blue', bg: CB_BG, box: CB_CORAL,
      eyebrow: CB_WHITE, qEyebrow: CB_WHITE, title: CB_YELLOW,
      logo: 'logo-commercial.png' },
    { key: 'yellow', name: 'Yellow', bg: CB_YELLOW, box: CB_BG,
      eyebrow: CB_WHITE, qEyebrow: CB_WHITE, title: CB_CORAL,
      logo: 'logo-commercial-blue.png' },
    { key: 'coral', name: 'Coral', bg: CB_CORAL, box: CB_YELLOW,
      eyebrow: CB_CORAL, qEyebrow: CB_BG, title: CB_BG,
      logo: 'logo-commercial-white.png' },
  ];
  let cbColour = CB_PRESETS[0].key;
  function cbPreset() {
    return CB_PRESETS.find((p) => p.key === cbColour) || CB_PRESETS[0];
  }
  // The three blocks and the ink the canvas fills each of them with. Two of
  // them travel with the preset; the headline is charcoal on its white box
  // under every one. Read by syncInkVars() so the caret, the placeholder
  // and the selection can never disagree with the type beside them.
  // The blocks the canvas draws on a WHITE box whatever the preset is, so
  // their editing chrome must never follow the coloured one. Named once
  // rather than tested in place, which is how the Quote card's two came to
  // be a hard-coded pair that the Discussion card would have had to extend
  // anyway.
  const ON_WHITE = new Set(['cbHead', 'cbqQuote', 'cbdHead', 'cbdCta']);
  function cbInks() {
    const p = cbPreset();
    return { cbEyebrow: p.eyebrow, cbTitle: p.title, cbHead: MEME_INK,
             // The Quote card's two blocks: its eyebrow follows the preset,
             // and the quote itself is charcoal on its white box under every
             // one -- the same arrangement, so the same reason this exists.
             // Without them the caret, the placeholder and the selection are
             // the card's own White on a white box, which is the meme
             // caption's recorded bug and was already repeated once here.
             cbqEyebrow: p.qEyebrow, cbqQuote: MEME_INK,
             // The Discussion card's two blocks. BOTH sit on a white box
             // under every preset, so both are charcoal and neither follows
             // the ground -- the third time this list has had to learn a
             // block, and every time it was a white caret on a white box
             // that said so.
             cbdHead: MEME_INK, cbdCta: MEME_INK };
  }

  const shown = { eyebrow: true, dek: true, gradient: true,
                  quote: true, source: true, caption: true,
                  textHead: true, body: true,
                  // Commercial Break: the eyebrow is optional by design and
                  // the arrow is the writer's choice.
                  cbEyebrow: true, cbArrow: true,
                  // The Quote card's eyebrow is optional the same way.
                  cbqEyebrow: true };
  // The Commercial Break card's own photograph, in the well the layout
  // reserves for it. The same record every other panel uses, so
  // panelImageMetrics(), drawPanelImage() and panBy() work on it unchanged.
  let cbPhoto = null;
  // THE QUOTE CARD'S INSET, off by default. A book cover, a poster, a
  // portrait -- the brief is explicit that it is not only books. It is a
  // PANEL record like the photograph above it, so the pan, the zoom and the
  // cover arithmetic are the ones already proven; what it adds is a frame
  // with a border, and an image shown WHOLE rather than cropped to fill,
  // because cropping a book cover takes the title off it.
  //   { img, scaleMultiplier, panX, panY, w, y }
  // `w` and `y` are the writer's own, so a frame they placed is not moved
  // behind their back; `x` is derived, like every other inset in this
  // engine -- see insetAnchorX()'s note. Null means no frame is drawn at
  // all, which is what "do not leave a visible placeholder" asks for.
  let cbqInset = null;
  // The Quote card's frame has its own selection rather than joining the
  // two-slot `insets` map: that map's pictures are ANCHORED TO THE TYPE and
  // have their x derived, a documented invariant this frame is the exception
  // to. Keeping it separate is what leaves that rule unwidened; the geometry
  // helpers it uses -- the clamp, `panBy`, the overlay's hit rect -- are the
  // shared ones.
  let cbqSel = false;       // the frame is picked up
  let cbqAdj = false;       // second selection: the picture moves, not the frame
  let cbqDrag = null;
  // The copy a legacy card held before its frozen breaks were collapsed,
  // kept on the card so the correction is recoverable rather than lossy.
  let cbLegacyText = null;
  let headLegacyText = null;
  // EDITING CHROME NEVER REACHES THE FILE. The empty photo well is drawn
  // with a dashed edge so it reads as a place a photograph goes rather than
  // a hole in the card -- but that is a thing the WRITER is shown, not part
  // of the graphic. Every export renders once with this on, reads the
  // canvas, and renders back. The flag is false at all other times, so no
  // other style's pixels can move: the six default cards still export
  // byte-identical.
  let exporting = false;
  // Its two surfaces a writer may recolour, from the brand's own four.
  let photo = null; // { img, scaleMultiplier, panX, panY }
  // Two bubble slots. Each is null or a record carrying the same four panel
  // fields as `photo`, so panelImageMetrics() and drawPanelImage() work on a
  // bubble unchanged, plus its centre in canvas pixels and a panel thumbnail.
  const bubbles = [null, null];

  // THE TWO INSET PICTURES: a photograph and a social comment, one of each
  // per card, either or both null. Each is TWO MODELS in one record. On a
  // headline or quote card it is a FREE FLOAT: `y` and `placed` are the
  // writer's own intent, held off the type by the bubble's guard rails and
  // re-placed by rescueImage() when the type moves under it. On a text card
  // it is a BLOCK IN THE COPY: `at` is the paragraph boundary it sits on and
  // `x`/`y` are OUTPUTS of the layout rather than state. `x` is an output
  // under both, from the anchor. That is why the models cannot fight -- in
  // flow the copy is laid out around a band, so there is no rectangle to
  // keep it off.
  const INSET_KINDS = ['photo', 'social'];
  const insets = { photo: null, social: null };
  let imageDrag = null;
  let insetSel = null;      // 'photo', 'social', or null for neither
  // Set when a MOVE has just been refused for want of room, so the repaint
  // that puts the image back on its old boundary does not clear the warning
  // it was refused with. Cleared by the next edit and the next drag.
  let imgRefused = false;
  let selected = -1;      // index of the selected bubble, -1 for none
  let adjusting = false;  // true => a drag pans the photo inside `selected`
  let bubbleDrag = null;
  let rescuing = false;
  let lastLayout = null;  // the layout the last render used, for the guards
  let dragState = null;
  let fileDragOver = false;
  let lastEdited = null;    // the block the emphasis buttons act on
  let fontsReady = false;
  const grad = { ...GRAD_DEFAULTS };

  // NULL IS "no colour background", and with it every expression below is the
  // one it replaced -- the technique `emFlags()` returning null and
  // `alignLeft()`'s `!isMeme()` already use, and what leaves every recorded
  // card where it was.
  let bgKey = null;
  // A BACKGROUND IS A FILE OR A COLOUR, and `bgRec()` is the ONE place a key
  // becomes a record, so nothing can disagree about whether one exists. The
  // six TODAY grounds are supplied artwork drawn 1:1 and carry a `file`; a
  // brand may instead declare flat `hex` values -- Jenna & Sheinelle's four
  // approved gradient swatches, which ARE colours and have no artwork to
  // fetch. Every record this card has ever had carries a file and no hex, so
  // each expression below is the one it replaced.
  const BG_BY_KEY = {};
  function bgRec() { return bgKey ? BG_BY_KEY[bgKey] || null : null; }
  function bgOn() { return !!bgRec(); }
  function bgImg() { const b = bgRec(); return b && b.file ? bgImgs[b.key] : null; }
  // Has the WRITER chosen what is behind the type -- a supplied background or
  // a photograph? This is the gate on automatic contrast, and it is the whole
  // reason the recorded hashes hold. Measured on the cards as they ship, the
  // default Headline card draws white at 2.29:1 over its own pale blue ground
  // and scrim and the Quote card at 2.42:1, so judging them would turn both
  // charcoal and change the approved reference design. That white is
  // DELIBERATE -- the scrim exists for it, as the contrast note's own
  // exemption records -- so with no chosen background nothing is judged at
  // all. The lockup's `photoBehindLogo()` is the same gate for the same
  // reason.
  function bgChosen() { return bgOn() || !!(photo && photo.img); }
  // Every supplied background has to have arrived before a frame is encoded,
  // or the preview and the file could differ -- which is exactly what the
  // brief forbids.
  function bgReady() {
    const img = bgImg();
    return !img || (img.complete && img.naturalWidth > 0);
  }
  // Resolves either way: a background that cannot be fetched must not hang
  // the export, and `bgReady()` stays false so the card simply draws its own
  // ground -- which is what the preview shows too, so the two still agree.
  function bgPromise() {
    const img = bgImg();
    if (!img || bgReady()) return Promise.resolve();
    return new Promise((res) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', res, { once: true });
    });
  }


  // The two official lockups. Both files are 720x98, so logoRect() returns
  // the same box whichever is selected and switching cannot move, resize or
  // reflow anything -- the dek gap and the bubble guard both read that rect.
  // Both are preloaded, so a switch never shows a frame without the lockup.
  // A BRAND SUPPLIES ITS OWN, and may supply only one: Jenna & Sheinelle's
  // artwork is white alone, and its reference uses white throughout --
  // including over the pale blue ground -- so that workspace shows no colour
  // choice rather than a choice with one answer. The same rule the meme
  // card's Align follows.
  const LOGOS = BRAND.logos || [
    { key: 'white', name: 'White', file: 'logo-white.png' },
    { key: 'black', name: 'Black', file: 'logo-black.png' },
  ];
  const logoImgs = {};
  LOGOS.forEach((l) => {
    const img = new Image();
    img.onload = () => render();
    img.src = `../../assets/${l.file}`;
    logoImgs[l.key] = img;
  });

  // THE SIX APPROVED BACKGROUNDS, drawn as supplied and never recreated from
  // a hex or a CSS gradient. Each arrives at exactly 1200x1500 -- the card's
  // own size -- so the card draws the file 1:1: nothing is scaled, nothing is
  // stretched and the artwork keeps its own appearance, which is what the
  // brief asks for in those words. `assets/backgrounds/build-swatches.py`
  // writes the small previews the control shows and prints what each file
  // measures.
  // THE NAMES ARE THE SUPPLIED ONES, mixed case included, and this table is
  // the one place that case is written down -- a mechanical rename would
  // bury the change that matters, which is this repository's standing rule.
  // A BRAND MAY DECLARE ITS OWN or none at all, and these six were not
  // designed against anyone else's palette. Jenna & Sheinelle declares FOUR of
  // its own -- its approved gradient swatches as flat grounds, which is what
  // `hex` is for; the Commercial Break workspace declares none and carries no
  // control at all, the "a control with no answers can only make the card
  // wrong" rule its own presets already follow.
  const BACKGROUNDS = BRAND.backgrounds || (BRAND.key ? [] : [
    { key: 'blue', name: 'Blue', file: 'Blue.jpg' },
    { key: 'grey', name: 'Grey', file: 'Grey.jpg' },
    { key: 'purple', name: 'Purple', file: 'purple.jpg' },
    { key: 'yellow', name: 'Yellow', file: 'yellow.jpg' },
    { key: 'red', name: 'Red', file: 'Red.jpg' },
    { key: 'green', name: 'Green', file: 'Green.jpg' },
  ]);
  const bgImgs = {};
  BACKGROUNDS.forEach((b) => { BG_BY_KEY[b.key] = b; });
  // EVERY FILE IS FETCHED AT BOOT, the same reason the two lockups and the
  // three Commercial Break marks are: a background swapped in on a click must
  // not leave the card blank for a frame, and an export must never encode a
  // card whose artwork had not arrived. `bgReady()` above is what the
  // download handler waits on, and a COLOUR is ready by construction -- there
  // is nothing to fetch, so `bgImg()` is null, `bgReady()` is true and
  // `bgPromise()` resolves at once without either being special-cased.
  BACKGROUNDS.filter((b) => b.file).forEach((b) => {
    const img = new Image();
    img.onload = () => render();
    img.src = `../../assets/backgrounds/${b.file}`;
    bgImgs[b.key] = img;
  });
  // The COMMERCIAL BREAK lockups, pre-sized by
  // assets/franchises/build-logo.py from the supplied artwork. They are this
  // card's own mark and never the TODAY one, so they are loaded separately
  // and drawn only by that layout.
  // ONE PER PRESET, all three fetched at boot: the lockup is artwork and
  // cannot be recoloured in code, and swapping an `src` on a click would
  // leave the mark missing for a frame on the first use of each colour --
  // the same reason `logoImgs` holds both TODAY marks rather than one.
  // Measured, the three files are 24 to 41KB and all come out 622x129, so
  // the card's own geometry is identical whichever one is drawn.
  const cbLogoImgs = {};
  CB_PRESETS.forEach((p) => {
    const img = new Image();
    img.onload = () => render();
    img.src = `../../assets/franchises/${p.logo}?v=1`;
    cbLogoImgs[p.key] = img;
  });

  // NULL IS AUTOMATIC, which is the eyebrow colour's own recorded pattern
  // and for its reason: the drawn mark is RESOLVED at paint time and never
  // copied into state, so an automatic lockup cannot fall out of step with
  // the picture under it and a writer's pick cannot be quietly overwritten.
  // 'white' / 'black' therefore mean PINNED -- the writer clicked -- and a
  // new card opens on null.
  // THERE IS NO THIRD CHIP, by request: the two show whichever colour is
  // resolved and clicking one pins it, so pinning is one-way on a card and
  // a new card starts automatic again.
  let logoKey = null;
  // What automatic resolves to with NO photograph behind the mark: the
  // card's own approved colour, which is where `blankDoc()` used to write
  // it. The Text card takes the ALTERNATE because white would vanish on a
  // background that pale -- measured off its reference, whose ink is
  // rgb(54,59,67).
  // A BRAND'S OWN PAIR, never the literals 'white' and 'black': this card's
  // LOGOS is [white, black], so for it the two expressions below ARE the
  // two words they replaced and every recorded hash holds by construction.
  // Jenna & Sheinelle's is [white, colour], and its text card sits on the
  // same pale `CARD_BG` where white measures 1.14:1 against the colour
  // mark's 3.45 -- the same reasoning reaching a second brand rather than a
  // second rule. The order in `brand.js` is what says which is which.
  function logoFallback() {
    return isText() ? LOGOS[LOGOS.length - 1].key : LOGOS[0].key;
  }
  // A BRAND MAY SUPPLY ONE LOCKUP, and then there is nothing to choose --
  // the same "a control with one answer" rule Align follows on the meme
  // card, which hides the row entirely. NO BRAND EXERCISES THIS TODAY:
  // Jenna & Sheinelle's artwork was white alone until the colour mark
  // arrived. The guard stays for the next brand, the way the registry's
  // optional `art` field does.
  function logoResolved() {
    if (LOGOS.length < 2) return LOGOS[0].key;
    if (logoKey && logoImgs[logoKey]) return logoKey;
    return logoAuto || logoFallback();
  }
  // What the LAST render decided, set beside the contrast note and read by
  // the draw a few lines later in the same pass. Null until a render has
  // judged a photograph, which is what makes `logoResolved()` fall back to
  // the card's own colour on every card that carries none.
  let logoAuto = null;
  const logoImgOf = () => logoImgs[logoResolved()] || logoImgs[LOGOS[0].key];

  // Canvas text needs the real face before the first measurement, or wrapping
  // and auto-sizing would be computed against a fallback. A brand names the
  // faces it is set in, because a brand's weights are its own: this one is
  // self-hosted and carries 200-900, Jenna & Sheinelle's arrives from an
  // Adobe Fonts kit and carries what that kit was published with.
  const FONT_PROBES = BRAND.fontProbes || [
    `900 100px ${SANS}`, `500 100px ${SANS}`, `700 100px ${SERIF}`,
    `400 100px ${SANS}`, `700 100px ${SANS}`,
    `italic 400 100px ${SANS}`, `italic 700 100px ${SANS}`,
  ];

  // LOADED IS NOT THE SAME AS PRESENT, AND NEITHER IS check(). Both were
  // measured rather than assumed, because getting this wrong is the whole
  // difference between a brand's own type and a lookalike:
  //   - document.fonts.load() resolves happily when NOTHING matched. It
  //     promises only that the lookup finished.
  //   - document.fonts.check('900 100px "neulis-neue"') returns TRUE when
  //     the kit serves only 400 and 700, because CSS font matching always
  //     finds a nearest face. Measured on the real kit: the advance of one
  //     string is identical at 600, 700, 800 and 900 (1744.1px) and
  //     identical again at 100 through 500 (1756.6px) -- two faces
  //     answering nine weights.
  // So the registry itself is read. A FontFace declares the weight it IS,
  // or the range a variable face COVERS, and that is the only thing that
  // answers "is this weight really on the page". A miss is reported rather
  // than swallowed: the card still draws, because refusing to render would
  // be worse, but nobody is told the result is the design.
  function faceServed(family, weight, italic) {
    const want = family.replace(/^['"]|['"]$/g, '');
    for (const f of document.fonts) {
      if (f.family.replace(/^['"]|['"]$/g, '') !== want) continue;
      if ((f.style === 'italic') !== !!italic) continue;
      const [lo, hi] = String(f.weight).split(/\s+/).map(Number);
      if (weight >= lo && weight <= (hi === undefined ? lo : hi)) return true;
    }
    return false;
  }

  const fontsPromise = Promise.all(FONT_PROBES.map((f) => document.fonts.load(f)))
    .then(() => {
      const missing = FONT_PROBES.filter((f) => {
        const m = /^(italic\s+)?(\d+)\s+\d+px\s+(.+)$/.exec(f);
        return m && !faceServed(m[3], Number(m[2]), !!m[1]);
      });
      if (missing.length) {
        window.__fontsMissing = missing;
        console.warn('[card] these weights are NOT served and are being drawn '
                     + 'in the nearest face the browser could find: '
                     + missing.join(', '));
      }
      fontsReady = true;
      render();
    });
  window.__fontsReady = fontsPromise;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  // The measure a style is set in. Only the quote card's blocks differ from
  // the headline's 1000, and the left edge is derived from the width rather
  // than stored, so the two can never disagree.
  function boxW(st) { return st.boxW || BOX_W; }

  // An empty block still has to hold its place, because the overlay shows a
  // placeholder there and that is what the writer clicks. Reserved as the
  // placeholder's OWN number of lines, not one: at display size "Click to
  // add a headline" is two lines in the box, and reserving one put the next
  // block's placeholder on top of it. The lines are blank, so the canvas
  // draws nothing and only the geometry is kept.
  function placeholderLines(el, st, size) {
    const t = (el && el.dataset.placeholder) || '';
    if (!t) return [''];
    return wrap(t, st, size, boxW(st), null).map(() => '');
  }
  // Centred in the canvas unless the style names its own left edge. The
  // override exists for ONE caller -- a list's body, whose box is the
  // ordinary one with the marker column taken off the left -- and it is
  // what lets wrap(), drawLine(), placeholderLines(), textBoxes() and the
  // overlay all follow the indent with no new argument threaded through
  // any of them.
  function boxLeft(st) { return st.boxLeft != null ? st.boxLeft : (W - boxW(st)) / 2; }
  // Where a CENTRED line is centred. Every style that existed before the meme
  // card centres on the card, and for all of them `boxLeft + boxW / 2` is
  // exactly CENTRE_X, so the default is the expression it replaced -- but a
  // caption belongs to a PANEL, and a panel's centre is not the card's. The
  // overlay already centres a block on its own box, so this is what makes the
  // canvas agree with it rather than a new idea.
  function centreX(st) { return st.centreX != null ? st.centreX : CENTRE_X; }

  // The editable's own characters, verbatim. The only transformation is
  // mapping our injected line-break newlines back to the single space each
  // one replaced -- that swap is length-preserving, so this is exactly what
  // the user typed. The canvas renders THIS, which is what keeps the caret
  // and the glyphs on the same layout.
  function blockText(el) {
    // A rich block's paragraphs are DOM boundaries, and its own newlines are
    // the paragraph breaks -- not the injected ones the other blocks carry.
    if (el && el.dataset && el.dataset.rich) {
      return blockParas(el).map((para) => para.text).join('\n');
    }
    return (el.textContent || '').replace(/\n/g, ' ');
  }

  // What the browser is allowed to leave in an editable: emphasis anywhere,
  // and paragraphs only in the block that takes them. Anything else is
  // unwrapped, keeping the words. Runs only when something disallowed is
  // actually there, because rewriting the active element's DOM disturbs the
  // caret.
  // `mark` joins the kept tags so a highlight survives every keystroke, the
  // round trip through getState(), a duplicate and an export -- the markup
  // IS the card's content, which is what the other two emphases already
  // rest on.
  const RICH_TAG = /^(b|strong|i|em|mark)$/;
  const PARA_TAG = /^(div|p|br)$/;
  function sanitiseRich(el) {
    const paras = !!(el.dataset && el.dataset.paras);
    let dirty = false;
    const walk = (node) => {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === Node.TEXT_NODE) continue;
        if (n.nodeType !== Node.ELEMENT_NODE) { n.remove(); dirty = true; continue; }
        const tag = n.tagName.toLowerCase();
        const keep = RICH_TAG.test(tag) || (paras && PARA_TAG.test(tag));
        if (!keep) {
          // A break in a single-line block leaves a SPACE behind rather than
          // nothing: pasting two lines into a headline should give two words,
          // not one run together. Length matters as well as sense -- the
          // overlay's text has to stay as long as the canvas's line, or
          // syncEditableBreaks refuses to rewrap it.
          if (PARA_TAG.test(tag) && n.previousSibling) {
            node.insertBefore(document.createTextNode(' '), n);
          }
          while (n.firstChild) node.insertBefore(n.firstChild, n);
          n.remove();
          dirty = true;
          continue;
        }
        // Every attribute goes, with ONE exception: a checkbox item's own
        // state, on a paragraph of the block that takes paragraphs. It has
        // to live in the markup -- that is what survives a reorder, a cut
        // and paste and the round trip through getState() -- so the
        // sanitiser has to be the thing that lets it through.
        // It is LEFT in place rather than removed and written back, because
        // `dirty` means "the DOM under the caret was rewritten" and a
        // checkbox list would report it on every keystroke.
        const tick = paras && node === el && n.dataset && n.dataset.checked === '1';
        for (const a of [...n.attributes]) {
          if (tick && a.name === 'data-checked') continue;
          n.removeAttribute(a.name);
          dirty = true;
        }
        walk(n);
      }
    };
    walk(el);
    if (paras && normaliseParas(el)) dirty = true;
    return dirty;
  }

  // The shape both engines read: top-level <div> paragraphs, hard breaks as
  // \n characters, and an empty paragraph holding the browser's own filler
  // <br> so it still draws a line box. Chrome leaves the FIRST paragraph as
  // bare text at the root, which is why this is needed rather than nice: the
  // CSS gap is `div + div`, so with a bare first paragraph the browser gave
  // the second one no gap while the canvas gave it 27px, and everything below
  // drifted. Runs only when something is actually out of shape.
  function normaliseParas(el) {
    if (!el.firstChild) return false;        // an empty block is left empty
    let dirty = false;

    // Nested blocks are lifted to the top level. CSS gives a nested div its
    // own line box; flattened into the paragraph around it, the canvas would
    // lose that line.
    // :scope matters here, and is not decoration: the block is itself a div,
    // so a plain 'div div' would match its own paragraphs against it and
    // unwrap the editable.
    let guard = 0;
    while (guard++ < 20) {
      const inner = el.querySelector(':scope > div > div, :scope > div > p, '
                                   + ':scope > p > div, :scope > p > p');
      if (!inner) break;
      const host = inner.parentNode;
      if (host === el) break;
      while (host.firstChild) host.parentNode.insertBefore(host.firstChild, host);
      host.remove();
      dirty = true;
    }

    // A break element becomes the character it stands for, except the lone
    // filler that keeps an empty paragraph a line tall.
    for (const br of [...el.querySelectorAll('br')]) {
      const host = br.parentNode;
      if (host.childNodes.length === 1) continue;   // the filler: an empty line
      br.replaceWith(document.createTextNode('\n'));
      dirty = true;
    }

    // Anything at the top level that is not a block is a paragraph of its
    // own, so it gets one.
    const run = [];
    const wrapRun = () => {
      if (!run.length) return;
      const box = document.createElement('div');
      el.insertBefore(box, run[0]);
      for (const n of run) box.appendChild(n);
      run.length = 0;
      dirty = true;
    };
    for (const child of [...el.childNodes]) {
      const block = child.nodeType === Node.ELEMENT_NODE
                 && BLOCK_TAG.test(child.tagName.toLowerCase());
      if (block) { wrapRun(); continue; }
      run.push(child);
    }
    wrapRun();
    return dirty;
  }

  // Smart punctuation through a rich block, node by node, so the emphasis
  // around the words survives the conversion.
  function smartRich(el) {
    let changed = false;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = smartText(n.data);
      if (t !== n.data) { n.data = t; changed = true; }
    }
    return changed;
  }

  // Tidied form. Used for the commit on blur, and for comparisons such as
  // the pristine-placeholder check -- never for rendering while editing.
  function readEditable(el) {
    return blockText(el).replace(/\s+/g, ' ').trim();
  }

  // Editorial punctuation, from the shared converter. Guarded so the page
  // still works if the script is missing rather than throwing on blur.
  function smartText(t) {
    return (typeof window.smartPunctuation === 'function') ? window.smartPunctuation(t) : t;
  }

  // The quote card's own punctuation. A featured quote is set in quotation
  // marks, so a committed quote that has none is enclosed in them. This runs
  // exactly where the punctuation tidy-up runs -- on the way out of the field
  // and again before an export -- and never while typing, so it cannot
  // disturb the caret or the one-to-one mapping between the overlay's
  // characters and the canvas's glyphs. The words are untouched; only the
  // marks around them are added, and deleting them is an ordinary edit.
  const MARK = /[\u201c\u201d"\u2018\u2019']/;
  function commitQuoteMarks(el) {
    if (el !== EDIT.quote || !isQuote() || !blockText(el).trim()) return false;
    const nodes = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) if (n.data.length) nodes.push(n);
    if (!nodes.length) return false;
    const first = nodes[0], last = nodes[nodes.length - 1];
    let changed = false;
    // Written into the text nodes at each end rather than over the block, so
    // a quote with an emphasised word in it keeps the emphasis.
    if (!MARK.test(first.data.trimStart().charAt(0))) {
      first.data = '\u201c' + first.data.trimStart();
      changed = true;
    }
    const tail = last.data.trimEnd();
    if (!MARK.test(tail.charAt(tail.length - 1))) {
      last.data = tail + '\u201d';
      changed = true;
    }
    return changed;
  }

  // Lays each editable box exactly over the type the canvas draws, so the
  // caret and selection land where the glyphs are. The text itself is
  // transparent -- the canvas underneath is what you actually see, which keeps
  // the preview and the exported JPG the same renderer.
  // Caret position as a character offset into the block's text, so it can be
  // restored across a rewrite.
  function caretOffset(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0).cloneRange();
    r.selectNodeContents(el);
    r.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return r.toString().length;
  }

  function setCaretOffset(el, offset) {
    // Through locate(), so it finds the right text node in a block whose
    // words are wrapped in emphasis rather than sitting in one node.
    const pos = locate(el, Math.max(0, offset));
    if (!pos) return;
    const r = document.createRange();
    r.setStart(pos.node, pos.offset); r.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(r);
  }

  // The canvas and the overlay used to agree because both wrapped greedily.
  // Once the engine chooses the canvas's breaks, CSS no longer matches it, so
  // the overlay is given those breaks as newlines (.edit-text is pre-wrap).
  // Swapping a space for a newline keeps the text the same length, so the
  // caret offset is unaffected -- and readEditable collapses whitespace, so
  // the user's text is unchanged.
  function syncEditableBreaks(el, lines, want) {
    if (!lines.length) return;
    // `want` is handed over where the lines alone are not the whole string:
    // a block that takes the writer's own breaks can end with one, which
    // CSS renders as no line at all and the canvas therefore drops -- so
    // the lines are a character short of the overlay, and without this the
    // length test below would refuse every rewrap from then on.
    const wanted = want == null ? lines.join('\n') : want;
    const cur = el.textContent;
    if (cur === wanted) return;
    // Swap whitespace for whitespace at the same positions, and nothing else.
    // Anything that would add or remove a character is refused: mid-word the
    // user's text legitimately differs from the trimmed, wrapped version --
    // typing a space gives "My " against a wanted "My" -- and rewriting there
    // would eat the character they just typed. Equal length also means the
    // caret offset survives untouched.
    if (cur.length !== wanted.length) return;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] === wanted[i]) continue;
      const a = cur[i], b = wanted[i];
      if ((a === ' ' || a === '\n') && (b === ' ' || b === '\n')) continue;
      return;
    }
    const focused = document.activeElement === el;
    const off = focused ? caretOffset(el) : null;
    // Written WHERE THE CHARACTERS LIVE rather than over the whole block:
    // every editable carries emphasis now, and emphasis is DOM structure, so
    // assigning textContent would flatten the bold out of a headline the
    // moment it rewrapped.
    let at = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const len = node.data.length;
      const slice = wanted.slice(at, at + len);
      if (node.data !== slice) node.data = slice;
      at += len;
    }
    // A structure this did not expect -- it would have to be one that holds
    // characters outside its text nodes -- falls back to the old rewrite.
    if (at !== wanted.length) el.textContent = wanted;
    if (focused && off !== null) setCaretOffset(el, off);
    // THE ONE PLACE SOFT BREAKS ARE WRITTEN, so the one place the model's
    // `display` can be brought up to date. Everything the writer does after
    // this is a splice against it.
    if (el.dataset && el.dataset.breaks) breakModel(el).display = el.textContent || '';
  }

  // The character immediately before the caret, as the Enter rules read it:
  // '' at the start of a paragraph, '\n' after a soft break, null when the
  // caret is not in this block or is a selection rather than a point.
  function charBefore(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    if (!r.collapsed) return null;
    // A block with no paragraphs has no `para` to measure within -- and
    // with emphasis in it the caret's own top-level node is only part of
    // the line, so measuring there would report '' in front of a <b> and
    // refuse a break the writer can see room for. The BLOCK is the scope.
    const para = (el.dataset && el.dataset.paras)
      ? topLevel(el, r.startContainer, r.startOffset) : el;
    if (!para) return null;
    const probe = document.createRange();
    probe.selectNodeContents(para);
    probe.setEnd(r.startContainer, r.startOffset);
    const t = probe.toString();
    return t.length ? t[t.length - 1] : '';
  }

  // The paragraph a node sits in: the child of the block itself. A caret can
  // also be anchored ON the block, with an offset into its children -- which
  // is where Chrome leaves it in an empty one -- so that case resolves to the
  // child it points at rather than walking out of the editable.
  function topLevel(el, node, offset) {
    if (node === el) {
      const kids = el.childNodes;
      if (!kids.length) return null;
      return kids[Math.min(offset || 0, kids.length - 1)];
    }
    let n = node;
    while (n && n.parentNode !== el) n = n.parentNode;
    return n && n.parentNode === el ? n : null;
  }

  // A soft line break, as the one character it is: a \n, because that is
  // what the canvas, the caret offsets and the emphasis flags all count.
  // Written here rather than through execCommand('insertLineBreak'), which
  // writes TWO of them at a paragraph's end and leaves the caret between.
  //
  // It does need a second one there, though, and that is measured rather
  // than copied: with white-space: pre-wrap a break at the very end of a
  // block renders no line at all -- "a\n" is one line box of 65px, "a\n\n"
  // is two -- so without it the caret would sit at the end of the line the
  // writer just left. The extra goes in BEHIND the caret, and the canvas
  // drops exactly the same trailing break CSS does, so it is invisible in
  // both engines.
  function insertBreak(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
    const r = sel.getRangeAt(0);
    const para = topLevel(el, r.startContainer, r.startOffset);
    if (!para) return false;
    r.deleteContents();
    const node = document.createTextNode('\n');
    r.insertNode(node);
    const rest = document.createRange();
    // The same scope question. Inserting into a bare text node SPLITS it,
    // so the new break is a sibling of the halves rather than a child of
    // the one `topLevel()` found -- measuring the rest within that half
    // would read empty mid-sentence and write a second break there.
    rest.selectNodeContents((el.dataset && el.dataset.paras) ? para : el);
    rest.setStart(node, 1);
    if (!rest.toString()) {
      node.parentNode.insertBefore(document.createTextNode('\n'), node.nextSibling);
    }
    const pos = document.createRange();
    pos.setStart(node, 1);
    pos.collapse(true);
    sel.removeAllRanges();
    sel.addRange(pos);
    return true;
  }

  // THE BREAK THE WRITER IS ASKING FOR MAY ALREADY BE DRAWN, and this is the
  // case the Enter key got wrong on every block that holds the writer's own
  // breaks. A caret at the END of a wrapped line, or at the START of the one
  // under it, sits against a newline the CANVAS wrote -- identical on screen
  // to one the writer typed, which is the entire reason the model is kept
  // beside the overlay. Pressing Enter there means "break here", and here is
  // exactly where it already breaks.
  //
  // So the soft break is PROMOTED to the writer's own instead of a second
  // one being inserted beside it. Measured before this existed: with the
  // caret at the end of "know" on a wrapped line, the model came out as
  // "...know \nabout..." -- a stranded space in front of the break, because
  // the splice maps that position back to where the space still lives in
  // `clean`; and with the caret at the start of the next line the key was
  // silently refused by the `'\n'` guard, so a writer could not make the
  // break survive a reflow at all.
  //
  // NO CHARACTER IS ADDED OR REMOVED -- only `clean` changes, a space for a
  // newline at one index -- so `clean` and `display` stay the same length
  // and every caret offset stays one to one, which is the invariant the
  // whole overlay rests on.
  function promoteSoftBreak(el) {
    if (!el || !el.dataset || !el.dataset.breaks) return false;
    const m = breakModel(el);
    const at = caretOffset(el);
    if (at === null || m.clean.length !== m.display.length) return false;
    let i = -1;
    if (m.display[at] === '\n') i = at;
    else if (at > 0 && m.display[at - 1] === '\n') i = at - 1;
    // Nothing adjacent, or the break there is already the writer's: the
    // caller's own guard refuses that second case, which is what keeps a
    // blank line off the card however hard the key is hit.
    if (i < 0 || m.clean[i] === '\n') return false;
    m.clean = m.clean.slice(0, i) + '\n' + m.clean.slice(i + 1);
    return true;
  }

  // Take the one character behind the caret out, optionally putting
  // another in its place. Used by the two rules that keep Enter and
  // Backspace exact inverses on a block that holds the writer's own breaks.
  function eatSpaceBack(el, replace) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
    const r = sel.getRangeAt(0);
    if (!r.collapsed) return false;
    const back = document.createRange();
    back.setStart(r.startContainer, r.startOffset);
    back.setEnd(r.startContainer, r.startOffset);
    try { back.setStart(r.startContainer, Math.max(0, r.startOffset - 1)); }
    catch (err) { return false; }
    // A caret at a node boundary has nothing behind it IN THAT NODE, so
    // walk back to the previous text node and take the character there.
    if (!back.toString()) {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let prev = null;
      let node;
      while ((node = walk.nextNode())) {
        if (node === r.startContainer) break;
        prev = node;
      }
      if (!prev || !prev.data.length) return false;
      back.setStart(prev, prev.data.length - 1);
      back.setEnd(prev, prev.data.length);
    }
    back.deleteContents();
    if (replace) {
      const node = document.createTextNode(replace);
      back.insertNode(node);
      back.setStart(node, 1);
    }
    back.collapse(true);
    sel.removeAllRanges();
    sel.addRange(back);
    return true;
  }

  // The character in FRONT of the caret, and taking it out. Enter absorbs
  // the one space it stands in for, and that space can be on either side:
  // a writer who puts the caret at the end of a word and presses Enter is
  // asking for the same break as one who puts it after the space. Measured
  // with only the backward half, "Everything we| know about…" came out as
  // "Everything we" over " know about…" -- the space stranded at the START
  // of the second line, where it shifts a centred line by half a space and
  // widens a Commercial Break box past its own ink.
  function charAfter(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    if (!r.collapsed) return null;
    const fwd = document.createRange();
    fwd.selectNodeContents(el);
    fwd.setStart(r.startContainer, r.startOffset);
    const t = fwd.toString();
    return t.length ? t[0] : '';
  }

  function eatSpaceForward(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
    const r = sel.getRangeAt(0);
    if (!r.collapsed) return false;
    const fwd = document.createRange();
    fwd.setStart(r.startContainer, r.startOffset);
    try { fwd.setEnd(r.startContainer, r.startOffset + 1); }
    catch (err) { fwd.setEnd(r.startContainer, r.startOffset); }
    // A caret at a node boundary has nothing in front of it IN THAT NODE, so
    // walk on to the next text node and take the character there -- the
    // mirror of the walk `eatSpaceBack()` does backwards.
    if (!fwd.toString()) {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node, found = false, next = null;
      while ((node = walk.nextNode())) {
        if (found && node.data.length) { next = node; break; }
        if (node === r.startContainer) found = true;
      }
      if (!next) return false;
      fwd.setStart(next, 0);
      fwd.setEnd(next, 1);
    }
    if (fwd.toString() !== ' ') return false;
    const keep = document.createRange();
    keep.setStart(r.startContainer, r.startOffset);
    keep.collapse(true);
    fwd.deleteContents();
    sel.removeAllRanges();
    sel.addRange(keep);
    return true;
  }

  // Split the paragraph at the caret in two, which is what a second Enter
  // does. The tail moves into a new paragraph after it, and the caret goes
  // to the start of that one; an empty paragraph keeps the browser's filler
  // break so it still has a line box to put the caret on.
  function splitParagraph(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
    const r = sel.getRangeAt(0);
    const para = topLevel(el, r.startContainer, r.startOffset);
    if (!para || para.nodeType !== Node.ELEMENT_NODE) return false;
    const tail = document.createRange();
    tail.selectNodeContents(para);
    tail.setStart(r.startContainer, r.startOffset);
    const box = document.createElement('div');
    box.appendChild(tail.extractContents());
    const filler = (node) => {
      // Nothing but breaks is nothing: the trailing one a soft break leaves
      // behind must not become the new paragraph's content.
      if (!node.textContent.replace(/\n/g, '')) {
        while (node.firstChild) node.removeChild(node.firstChild);
        node.appendChild(document.createElement('br'));
      }
    };
    filler(box);
    filler(para);
    para.parentNode.insertBefore(box, para.nextSibling);
    const pos = document.createRange();
    pos.setStart(box, 0);
    pos.collapse(true);
    sel.removeAllRanges();
    sel.addRange(pos);
    return true;
  }

  // Move the item the caret is in, up or down. The ITEM moves, not the
  // words inside it, so the caret's own container and offset still mean
  // what they meant and the selection is simply put back. Numbering
  // follows by construction -- a number is drawn from position, never
  // stored -- which is the whole of "renumber automatically".
  function moveItem(dir) {
    const el = EDIT.body;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
    const r = sel.getRangeAt(0);
    const para = topLevel(el, r.startContainer, r.startOffset);
    if (!para || para.nodeType !== Node.ELEMENT_NODE) return false;
    const swap = dir < 0 ? para.previousElementSibling : para.nextElementSibling;
    if (!swap) return false;
    if (dir < 0) el.insertBefore(para, swap);
    else el.insertBefore(swap, para);
    const pos = document.createRange();
    pos.setStart(r.startContainer, r.startOffset);
    pos.collapse(true);
    sel.removeAllRanges();
    sel.addRange(pos);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // A checkbox item's state, toggled on the item itself. No input event:
  // nothing about the copy changed, so the refusal machinery has nothing
  // to weigh, and the repaint is what tells the workspace the card was
  // worked on.
  function toggleListItem(i) {
    const para = EDIT.body.children[i];
    if (!para) return false;
    if (para.dataset.checked === '1') delete para.dataset.checked;
    else para.dataset.checked = '1';
    render();
    return true;
  }

  // The last text card that FITTED, kept so that an edit which would cross
  // the floor above the lockup can be refused outright rather than drawn
  // into it. Markup and caret together: the caret belongs where it was
  // before the refused keystroke, which is exactly where this was taken.
  let textGood = null;
  // Set when an edit has just been refused, so the repaint that puts the
  // card back does not clear the warning it was refused with. Cleared by the
  // next edit, which is the writer shortening the copy.
  let textRefused = false;
  // WHICH FAULT it was, on a commercial card, so the warning that survives
  // the restoring repaint says the useful thing: 'lines', 'box' (the content
  // crossing the box's own edge), 'arrow' (the arrow switched on with no
  // room for it) or 'top' (the two boxes meeting). Null everywhere else --
  // the text and meme cards have one fault and `textRefused` says it.
  let refusedCause = null;
  // Which blocks the hard floor guards. The text card's two, a meme card's
  // five captions, or the commercial card's three -- the mechanism is the
  // same and naming the blocks in one place is what let the meme card have
  // it for nothing, and the commercial card after it.
  function guardedBlocks() {
    if (isMeme()) return MEME_EDIT.filter(Boolean);
    if (isCommercial()) return [EDIT.cbEyebrow, EDIT.cbTitle, EDIT.cbHead].filter(Boolean);
    if (isCbQuote()) return [EDIT.cbqEyebrow, EDIT.cbqQuote].filter(Boolean);
    if (isCbDiscussion()) return [EDIT.cbdHead, EDIT.cbdCta].filter(Boolean);
    return [EDIT.textHead, EDIT.body];
  }
  function guardedStyle() {
    return isMeme() || isText() || isCbCard();
  }

  function rememberText() {
    const els = guardedBlocks();
    const live = document.activeElement;
    const inSet = els.indexOf(live) >= 0;
    textGood = {
      els,
      html: els.map((e) => e.innerHTML),
      // The MODEL as it stood with that markup. The html above is the
      // DISPLAY's, soft breaks and all, so putting it back has to put the
      // matching pair back too -- a splice afterwards would read those
      // soft breaks as the writer's.
      model: els.map((e) => {
        const m = e.dataset && e.dataset.breaks ? breakModel(e) : null;
        return m ? { clean: m.clean, display: m.display } : null;
      }),
      el: inSet ? live : null,
      caret: inSet ? caretOffset(live) : null,
    };
  }

  // Put it back. Returns false when there is nothing to go back to, so the
  // caller can let the edit stand rather than empty the card.
  function refuseEdit() {
    if (!textGood) return false;
    const els = textGood.els;
    if (els.every((e, i) => e.innerHTML === textGood.html[i])) return false;
    els.forEach((e, i) => {
      e.innerHTML = textGood.html[i];
      const m = textGood.model[i];
      if (m) breakModels.set(e, { clean: m.clean, display: m.display });
    });
    if (textGood.el && !textGood.el.hidden) {
      textGood.el.focus();
      if (textGood.caret !== null) setCaretOffset(textGood.el, textGood.caret);
    }
    return true;
  }

  function setStyles(el, props) {
    for (const k in props) if (el.style[k] !== props[k]) el.style[k] = props[k];
  }

  function placeEditable(b) {
    const { el, lines, baselines, st, size } = b;
    if (!b.visible) {
      el.hidden = true;
      // A block that is not laid out has no band either, or a rule written
      // for the card before this one would outlive it.
      if (b.paras) setFlowGap(el, null);
      return;
    }
    el.hidden = false;
    // :empty cannot see a block as blank any more: with markup allowed in
    // every block, Chrome leaves a <br> behind when the last character goes.
    // The placeholder follows the block's TEXT instead.
    el.classList.toggle('is-blank', !blockText(el).trim());
    // The body wraps ITSELF: CSS and the canvas break it greedily at the same
    // measure, with letter-spacing and word-spacing both zero, so injecting
    // the canvas's breaks would write newlines into a block whose newlines
    // mean something -- a paragraph.
    if (!b.wrapsItself) syncEditableBreaks(el, lines, b.want);
    const leading = st.leading, tracking = st.tracking, family = st.family, weight = st.weight;
    const m = metrics(st, size);
    const lineH = size * leading;
    const count = Math.max(1, lines.length);
    const firstBaseline = baselines.length ? baselines[0] : H - 200;
    // CSS puts half the leading above the ascent; undo that to hit the baseline.
    const top = firstBaseline - m.fontAscent - (lineH - (m.fontAscent + m.fontDescent)) / 2;
    // Write a property only when it actually changes: churning the active
    // element's geometry on every keystroke is a way to disturb the caret.
    setStyles(el, {
      textAlign: alignLeft() ? 'left' : 'center',
      // The hang, mirrored. Measured in Chromium: text-indent moves a CENTRED
      // first line by half its value and a left-aligned one by the whole of
      // it -- exactly the ratio between the two canvas shifts, so the one
      // value lands the caret on the glyphs either way. No character is added
      // or removed, so the caret offsets are untouched.
      // ...and the optical correction with it, for the block that takes one.
      // CSS indents the FIRST line only, so the lines below it drift by the
      // spread of the bearings -- measured 5px at 88px type, where a
      // character is about 40 wide, which is inside the "within a
      // character" standard and is hit-tested rather than assumed.
      textIndent: lines.length
        ? `${-leadHang(lines[0], st, size)
             - (st.inkLeft ? opticalLeft(lines[0], st, size) : 0)}px`
        : '0px',
      left: `${boxLeft(st)}px`,
      width: `${boxW(st)}px`,
      top: `${top}px`,
      height: `${lineH * count + (b.extra || 0)}px`,
      fontFamily: family,
      fontWeight: String(weight),
      fontSize: `${size}px`,
      lineHeight: `${lineH}px`,
      letterSpacing: `${(tracking * size).toFixed(3)}px`,
      // The same px value the canvas uses: CSS word-spacing and letter-spacing
      // treat the space glyph exactly as Canvas does, so the caret and the
      // selection keep landing on the glyphs.
      wordSpacing: `${wordSpacingPx(st, size).toFixed(3)}px`,
      fontKerning: 'normal',
    });
    // Paragraph spacing, in the canvas pixels the overlay is laid out in, so
    // the browser's gap between paragraphs is the one the canvas drew.
    if (b.paras) {
      // The body's own 27px, unless the block names its own. A meme caption's
      // paragraphs are LINES -- the writer's deliberate breaks -- so its gap
      // is zero and the canvas spaces them at the ordinary pitch.
      const gap = `${b.paraGap != null ? b.paraGap : PARA_EXTRA}px`;
      if (el.style.getPropertyValue('--para-gap') !== gap) el.style.setProperty('--para-gap', gap);
      setFlowGap(el, b.flowGaps);
    }
  }

  // The bands' gaps, as STYLESHEET RULES rewritten in place -- one per
  // boundary that has a picture on it. They cannot be inline styles on the
  // paragraph <div>s: sanitiseRich() strips every attribute from a kept
  // element, so the margins would be wiped by the next keystroke and the
  // gaps would flicker out from under the caret. No character is added or
  // removed and nothing is nested, so paragraphsOf(), normaliseParas() and
  // every offset in this file are untouched.
  let flowSheet = null;
  function setFlowGap(el, gaps) {
    const list = gaps || [];
    if (!flowSheet) {
      if (!list.length) return;
      flowSheet = document.createElement('style');
      flowSheet.id = 'flowGap';
      document.head.appendChild(flowSheet);
    }
    const rule = list.map((g) =>
      `#${el.id} > div:nth-child(${g.child}) { margin-top: ${g.px.toFixed(2)}px; }`).join('\n');
    if (flowSheet.textContent !== rule) flowSheet.textContent = rule;
  }

  function getPanelRect() {
    return { minX: 0, maxX: W, minY: 0, maxY: H };
  }

  function panelImageMetrics(panel, bbox) {
    const bboxW = bbox.maxX - bbox.minX;
    const bboxH = bbox.maxY - bbox.minY;
    // COVER by default, and CONTAIN where a caller asks for it: the Quote
    // card's frame is a fixed size that the artwork does not share, so the
    // whole picture has to fit inside rather than fill it. One `Math.min`
    // against one `Math.max`; every caller that sets no flag evaluates the
    // expression it always did.
    const baseScale = panel.contain
      ? Math.min(bboxW / panel.img.width, bboxH / panel.img.height)
      : Math.max(bboxW / panel.img.width, bboxH / panel.img.height);
    const effScale = baseScale * panel.scaleMultiplier;
    const drawW = panel.img.width * effScale;
    const drawH = panel.img.height * effScale;
    const halfExtraW = Math.max(0, (drawW - bboxW) / 2);
    const halfExtraH = Math.max(0, (drawH - bboxH) / 2);
    const panXpx = clamp(panel.panX * bboxW, -halfExtraW, halfExtraW);
    const panYpx = clamp(panel.panY * bboxH, -halfExtraH, halfExtraH);
    return { drawW, drawH, panXpx, panYpx };
  }

  // target defaults to the visible canvas; a caller may pass its own
  // photo layer so the two can never drift apart.
  function drawPanelImage(panel, bbox, target) {
    const g = target || ctx;
    const { drawW, drawH, panXpx, panYpx } = panelImageMetrics(panel, bbox);
    const cx = bbox.minX + (bbox.maxX - bbox.minX) / 2 + panXpx;
    const cy = bbox.minY + (bbox.maxY - bbox.minY) / 2 + panYpx;
    g.drawImage(panel.img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  }

  // panX/panY are fractions OF THE BBOX, so a 433px bubble and the 1200x1500
  // background cannot share a divisor. One helper, both callers.
  function panBy(panel, bbox, dxPx, dyPx, startPanX, startPanY) {
    const bw = bbox.maxX - bbox.minX;
    const bh = bbox.maxY - bbox.minY;
    panel.panX = (startPanX * bw + dxPx) / bw;
    panel.panY = (startPanY * bh + dyPx) / bh;
  }

  /* ---------- the supporting image ---------- */

  // It behaves like a bubble: clicked, dragged and resized on the canvas,
  // held off the type and the lockup by the same guard rails. The band model
  // this replaced docked it to an edge and reflowed the copy around it; the
  // type is fixed now and the IMAGE is what moves, which is why no layout
  // reads this any more.
  //
  // Three aspects, with the starting sizes the brief gives as a fraction of
  // the 1200 canvas. They are ratios, not fixed sizes: a frame is resized
  // from its corners and keeps its shape.
  const IMAGE_SHAPES = {
    horizontal: { ar: 4 / 3, w: 0.70 * W },     // 840 x 630
    square: { ar: 1, w: 0.50 * W },             // 600 x 600
    vertical: { ar: 3 / 4, w: 0.45 * W },       // 540 x 720
  };
  const IMAGE_MIN_W = 220;
  // A SOCIAL COMMENT has a floor of its own, and the reason is legibility
  // rather than composition: a screenshot exists to be READ. At 600 a
  // 1080px phone capture draws at 0.556, so body text captured at 3x (42px)
  // lands at 23px on the exported card; at a photograph's 220 the same text
  // would be 8.5px. The automatic fit stops here and warns instead of
  // shrinking a comment out of readability -- the writer may still drag a
  // corner past it, because that is a choice rather than something done to
  // them: a comment below this width is refused outright, by the slider and
  // by a corner drag alike, and the card says to shorten the copy instead.
  // The one exception is the card's own height, which can force a tall
  // screenshot narrower -- otherwise it could not be shown at all.
  const SOCIAL_MIN_W = 600;
  // The insets are the BUBBLE's own, because "behaves like the bubble"
  // should mean the same numbers: 60 off every card edge so nothing is ever
  // clipped, and 40 of air between the frame and any ink.
  const imageEdge = () => BUBBLE_EDGE;
  const imageClear = () => BUBBLE_CLEAR;

  // TWO PICTURES OF THE SAME SHAPE. A card may carry one PHOTOGRAPH and one
  // SCREENSHOT at once, and they are one record type with one difference:
  // where the aspect comes from. A photograph takes it from the shape the
  // writer picked; a social comment takes it from the FILE, which is the
  // whole of "do not force social screenshots into photographic
  // proportions". Everything else -- the anchor, the guard rails, the
  // placement search, the drag, the handles, the flow band -- is shared,
  // because none of it ever cared which picture it was moving.
  const liveInsets = () => INSET_KINDS.map((k) => insets[k]).filter((el) => el && el.img);
  const insetMinW = (el) => (el.kind === 'social' ? SOCIAL_MIN_W : IMAGE_MIN_W);

  // ---- the inset pictures' one boundary system ----
  // They live in the CARD'S OWN MEASURE: the same box that style sets its
  // copy in, so a picture and the type share one left edge and one centre
  // axis. That is what makes the rules shared rather than copied -- the
  // numbers are read off the style (1000 inset 100 on a headline and a text
  // card, the quote card's own 1040 inset 80) instead of written out per
  // template.
  function insetStyle() {
    if (isQuote()) return QUOTE;
    if (isText()) return BODY;
    return headStyle();
  }
  function insetBox() {
    const st = insetStyle();
    return { left: boxLeft(st), width: boxW(st) };
  }
  // A frame is never wider than the copy it belongs to.
  const imageMaxW = () => insetBox().width;

  // THE ANCHOR. Centred type centres the frame on the card's axis; left
  // alignment puts its left edge on the copy's own left edge. It is DERIVED
  // and never stored, which is the whole of "the alignment is automatic":
  // there is no second place where x could fall out of step, so a resize, a
  // change of Align and a reload all land on the same number. Both results
  // are inside the 60px safe edge by construction -- the left edge is 80 at
  // the narrowest and a centred frame is inset (1200 - measure) / 2.
  function insetAnchorX(w) {
    const box = insetBox();
    return alignLeft() ? box.left : CENTRE_X - w / 2;
  }

  // Is a picture a block IN the copy rather than a float OVER it? Only the
  // text card sets copy in paragraphs, so only there is there a flow for one
  // to join -- and measured, a free frame has NOWHERE to go on a text card
  // carrying real copy, which is why that is the card that reflows.
  function imageInFlow(el) { return isText() && !!(el && el.img); }

  // The boundary a picture sits on. 0 is above the body -- under the
  // headline when there is one -- k is before paragraph k, and n is below
  // the last paragraph, so the four positions the brief names are the whole
  // range and nothing else has to be enumerated.
  function imageAt(el) {
    return el && typeof el.at === 'number' ? el.at : 0;
  }

  // The rect a picture actually occupies, whichever model is live, so the
  // draw, the overlay's hit node, the handles and the suite all read one
  // thing. In flow it is an output of the layout; floating it is state.
  function frameOf(el) {
    if (!el || !el.img) return null;
    if (isText()) {
      const r = lastLayout && lastLayout.bands && lastLayout.bands[el.kind];
      return r ? frameAt(r.x, r.y, r.w, r.h) : null;
    }
    if (!el.placed) return null;
    return frameAt(el.x, el.y, el.w, el.h);
  }

  // Two rectangles clear of each other, the first inflated by pad. The rect
  // counterpart of circleClearsRect(), and the only new geometry the move
  // from a circle to a rectangle needed.
  function rectsClear(f, r, pad) {
    return f.x1 <= r.x0 - pad || f.x0 >= r.x1 + pad
        || f.y1 <= r.y0 - pad || f.y0 >= r.y1 + pad;
  }

  function frameAt(x, y, w, h) {
    return { x0: x, y0: y, x1: x + w, y1: y + h, w, h };
  }

  // Inside the card's margins. The x argument is IGNORED: horizontally the
  // frame belongs to the text composition, so there is one x it can have.
  // Only y is the writer's, and it is clamped to the safe area.
  function clampFrame(x, y, w, h) {
    const e = imageEdge();
    return { x: insetAnchorX(w), y: clamp(y, e, Math.max(e, H - e - h)) };
  }

  function imageLegal(f, ko) {
    const pad = imageClear();
    const e = imageEdge();
    if (f.x0 < e - 0.5 || f.y0 < e - 0.5 || f.x1 > W - e + 0.5 || f.y1 > H - e + 0.5) return false;
    if (!rectsClear(f, ko.logo, pad)) return false;
    for (const r of ko.text) if (!rectsClear(f, r, pad)) return false;
    // The OTHER picture, if the card carries one.
    for (const r of ko.rects || []) if (!rectsClear(f, r, pad)) return false;
    // The bubbles, with the circle test the bubbles already use rather than
    // their bounding boxes: a ring may sit in the corner of the frame's
    // clearance, which a box test would refuse for nothing.
    for (const b of ko.bubbles || []) {
      if (!circleClearsRect(b.cx, b.cy, BUBBLE_R, f, pad)) return false;
    }
    return true;
  }

  function imageBlocker(f, ko) {
    const pad = imageClear();
    if (!rectsClear(f, ko.logo, pad)) return ko.logo;
    for (const r of ko.text) if (!rectsClear(f, r, pad)) return r;
    for (const r of ko.rects || []) if (!rectsClear(f, r, pad)) return r;
    // An escape is a push off a RECT, so a blocking bubble hands over the
    // box built with the keep-out. Legality is still the circle above; this
    // only decides which way to move, and conservatively. The box is built
    // ONCE, in bubbleKeepOut(), because placeFrame() compares blockers by
    // identity to tell whether a candidate escaped the one it was pushed
    // out of -- a fresh object each call would never look escaped and the
    // walk would spin to its pass limit and report the drag blocked. The
    // other picture's rect is built once for the same reason.
    for (const b of ko.bubbles || []) {
      if (!circleClearsRect(b.cx, b.cy, BUBBLE_R, f, pad)) return b.rect;
    }
    return null;
  }

  // The shortest push that takes the frame out of one inflated rect. TWO
  // candidates rather than the rect form's four, because sideways is not a
  // direction this frame can move in any more: above the obstruction or
  // below it, nearest first. That is also exactly what "the image moves
  // into the space above or below the text" always meant.
  function escapeFrame(x, y, w, h, rect, pad) {
    const out = [
      { x, y: rect.y0 - pad - h },
      { x, y: rect.y1 + pad },
    ];
    out.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
    return out;
  }

  // Move the frame as close to (x, y) as the guards allow: push it straight
  // back out of whatever it is touching and repeat, exactly as placeBubble()
  // does. Returns null when nothing legal is within reach.
  function placeFrame(x, y, w, h, ko) {
    let p = clampFrame(x, y, w, h);
    for (let pass = 0; pass < 12; pass++) {
      const f = frameAt(p.x, p.y, w, h);
      const hit = imageBlocker(f, ko);
      if (!hit) return p;
      let moved = null;
      for (const cand of escapeFrame(p.x, p.y, w, h, hit, imageClear())) {
        const c = clampFrame(cand.x, cand.y, w, h);
        const cf = frameAt(c.x, c.y, w, h);
        if (imageBlocker(cf, ko) !== hit) { moved = c; break; }
      }
      if (!moved) return null;
      p = moved;
    }
    const f = frameAt(p.x, p.y, w, h);
    return imageLegal(f, ko) ? p : null;
  }

  // Somewhere legal for a frame of this size, preferring the room above the
  // type and then the room below it -- which is where the reference cards put
  // a photograph. One column rather than a grid, because x is the anchor's:
  // a 10px scan down the card costs a hundred and forty tests.
  function findSpot(w, h, ko) {
    const e = imageEdge();
    const x = insetAnchorX(w);
    const best = { above: null, below: null };
    const mid = ko.text.length
      ? ko.text.reduce((a, r) => a + (r.y0 + r.y1) / 2, 0) / ko.text.length
      : H / 2;
    for (let y = e; y + h <= H - e; y += 10) {
      if (!imageLegal(frameAt(x, y, w, h), ko)) continue;
      const slot = (y + h / 2) < mid ? 'above' : 'below';
      if (!best[slot]) best[slot] = { x, y };
    }
    return best.above || best.below;
  }

  // A frame of this width in this picture's own aspect, inside the measure
  // and inside the card. The HEIGHT is always derived -- which is the whole
  // of a social comment's sizing: a short comment takes a compact frame and
  // a long one a tall frame, with no preset in the way. The card's own
  // height may force a width below the legibility floor; it wins, because a
  // screenshot taller than the card cannot be shown at all otherwise.
  function frameSize(el, w) {
    const e = imageEdge();
    let ww = clamp(w, insetMinW(el), imageMaxW());
    let hh = ww / el.ar;
    const maxH = H - 2 * e;
    if (hh > maxH) { hh = maxH; ww = hh * el.ar; }
    return { w: ww, h: hh };
  }

  // The STANDARD size, then 6% smaller at a time down to that picture's own
  // floor, and the first that has somewhere legal to go wins. One search,
  // used by every arrival and every shape change -- which is what lets a
  // centred composition, where no standard size fits at the anchor, take a
  // smaller picture rather than none. It is never run again afterwards: a
  // size the writer chose is not changed behind their back.
  function fitInset(el, wantW, ko, nearY) {
    for (let k = 0; k <= 12; k++) {
      const box = frameSize(el, wantW * (1 - k * 0.06));
      if (box.w < insetMinW(el) - 0.5 && k) break;
      const spot = (nearY == null ? null : placeFrame(0, nearY - box.h / 2, box.w, box.h, ko))
                || findSpot(box.w, box.h, ko);
      if (spot) return { w: box.w, h: box.h, x: spot.x, y: spot.y };
    }
    return null;
  }

  // One record per live bubble: its centre for the circle test and its box,
  // built once, for the escape.
  function bubbleKeepOut() {
    return bubbles.filter(Boolean).map((b) => ({
      cx: b.cx, cy: b.cy,
      rect: { x0: b.cx - BUBBLE_R, y0: b.cy - BUBBLE_R,
              x1: b.cx + BUBBLE_R, y1: b.cy + BUBBLE_R },
    }));
  }

  // Everything a picture keeps off, including the other picture. `self` is
  // excluded so a frame is never held off itself.
  function imageKeepOut(self, l) {
    return { logo: logoDrawRect(), text: textBoxes(l || lastLayout),
             bubbles: bubbleKeepOut(),
             rects: liveInsets().filter((el) => el !== self)
                                .map(frameOf).filter(Boolean) };
  }

  // Place a held picture if there is now room for it. Called on every
  // render, so one that would not fit lands by itself the moment the copy is
  // shortened -- at the size it has, never a smaller one, because the fit
  // runs on arrival only.
  function tryPlace() {
    // In flow there is nothing to place: the layout puts each band where its
    // `at` says and holds the picture when it will not fit.
    if (isText()) return false;
    let moved = false;
    for (const el of liveInsets()) {
      if (el.placed) continue;
      const spot = findSpot(el.w, el.h, imageKeepOut(el));
      if (!spot) continue;
      el.x = spot.x;
      el.y = spot.y;
      el.placed = true;
      moved = true;
    }
    if (moved) syncImageControls();
    return moved;
  }

  function drawCardImage() {
    for (const el of liveInsets()) {
      const f = frameOf(el);
      if (!f) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(f.x0, f.y0, f.w, f.h);
      ctx.clip();
      // The same call the background photo and every bubble make, so the
      // cover-fit, the zoom and the pan clamp are the proven ones and
      // nothing can be stretched: the frame is simply the bbox. For a social
      // comment the frame's aspect IS the file's, so this cover fit is a
      // contain fit -- nothing is cropped, and the screenshot is drawn from
      // the decoded original in one pass at full resolution.
      drawPanelImage(el, { minX: f.x0, maxX: f.x1, minY: f.y0, maxY: f.y1 });
      ctx.restore();
    }
  }

  /* ---------- the two pictures' controls ---------- */

  // One group each, the same shape: Add/Replace and Remove always on show,
  // and the options only while that picture is SELECTED. That is what the
  // brief asks for and also what keeps the toolbar from growing -- it was
  // already at the limit of one window size before the second picture.
  const EL_INSET = { photo: null, social: null };
  function insetEls(kind) {
    if (EL_INSET[kind]) return EL_INSET[kind];
    const p = kind === 'social' ? 'social' : 'image';
    const id = (suffix) => document.getElementById(p + suffix);
    EL_INSET[kind] = {
      group: id('Group'), file: id('File'), pick: id('Pick'), remove: id('Remove'),
      opts: id('Opts'), zoom: id('Zoom'), adjust: id('Adjust'),
      shape: kind === 'photo' ? id('Shape') : null,
      width: kind === 'social' ? id('Width') : null,
      reset: kind === 'social' ? id('Reset') : null,
    };
    return EL_INSET[kind];
  }

  function syncImageControls() {
    for (const kind of INSET_KINDS) {
      const el = insetEls(kind);
      if (!el.group) continue;
      const pic = insets[kind];
      const on = !!(pic && pic.img);
      const sel = on && insetSel === kind;
      el.remove.hidden = !on;
      // Only while selected, so a card with two pictures shows one set of
      // options at a time and the toolbar stays the height it was.
      el.opts.hidden = !sel;
      el.pick.textContent = on ? 'Replace'
        : (kind === 'social' ? 'Add screenshot' : 'Add image');
      if (!on) continue;
      if (el.shape) {
        for (const b of el.shape.querySelectorAll('button')) {
          b.classList.toggle('is-on', b.dataset.v === pic.shape);
        }
      }
      if (el.width) {
        el.width.min = String(Math.round(SOCIAL_MIN_W));
        el.width.max = String(Math.round(imageMaxW()));
        el.width.value = String(Math.round(pic.w));
      }
      el.zoom.value = String(pic.scaleMultiplier);
      if (el.adjust) {
        const live = sel && adjusting;
        el.adjust.classList.toggle('is-on', live);
        el.adjust.setAttribute('aria-pressed', String(live));
      }
    }
  }

  // Held but unplaced: there is a picture and nowhere legal for it yet. The
  // FLOAT's state only -- in flow the layout says so, with its own held
  // list, because there the question is whether the copy leaves a band's
  // worth of room rather than whether a rectangle fits beside it.
  function homelessInsets() {
    return isText() ? [] : liveInsets().filter((el) => !el.placed);
  }
  function imageHomeless() { return homelessInsets().length > 0; }

  // A picture's own words, for a warning that has to name one of two.
  const insetName = (el) => (el && el.kind === 'social' ? 'social comment' : 'inset image');

  function setInsetImage(kind, img, shape) {
    const prev = insets[kind];
    const keepPan = prev && prev.img
      ? { scaleMultiplier: prev.scaleMultiplier, panX: prev.panX, panY: prev.panY }
      : { scaleMultiplier: 1, panX: 0, panY: 0 };
    let el;
    if (kind === 'social') {
      // THE ASPECT IS THE FILE'S. Everything about a social comment's
      // sizing follows from this one line: the frame cannot crop the
      // screenshot, because it is the screenshot's own shape.
      const ar = (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
      el = { kind, img, ar: ar || 1, x: 0, y: 0, at: 0, placed: false, ...keepPan };
      // As wide as the copy's measure, which is the most legible the card
      // allows; the fit below takes it down only as far as it must.
      const box = frameSize(el, imageMaxW());
      el.w = box.w; el.h = box.h;
    } else {
      const sh = IMAGE_SHAPES[shape] ? shape : 'horizontal';
      el = { kind, img, shape: sh, ar: IMAGE_SHAPES[sh].ar,
             x: 0, y: 0, at: 0, placed: false, ...keepPan };
      const box = frameSize(el, IMAGE_SHAPES[sh].w);
      el.w = box.w; el.h = box.h;
    }
    insets[kind] = el;
    // ON ARRIVAL, and only on arrival, the picture fits itself to the room:
    // the standard size first and then smaller. With the frame anchored to
    // the type a centred composition has nowhere for a standard size to go,
    // and a smaller picture is a better answer than a warning. After this
    // the size is the writer's and nothing resizes it for them.
    if (!isText() && lastLayout) {
      const fit = fitInset(el, el.w, imageKeepOut(el));
      if (fit) Object.assign(el, fit, { placed: true });
    }
    insetSel = kind;
    adjusting = false;
    imgRefused = false;
    syncImageControls();
    render();
  }

  function loadInsetFile(kind, file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // The bytes ride on the image, so a saved card re-decodes the file the
      // writer chose rather than a re-encode of it. See assets/store.js.
      if (window.CardStore) window.CardStore.rememberSource(img, file);
      const prev = insets[kind];
      setInsetImage(kind, img, prev ? prev.shape : 'horizontal');
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  function setImageShape(shape) {
    const el = insets.photo;
    if (!el) return;
    const spec = IMAGE_SHAPES[shape];
    if (!spec) return;
    // Only the VERTICAL centre is worth keeping across a shape change now:
    // horizontally the anchor decides, whatever shape it is.
    const cy = el.y + el.h / 2;
    const was = { shape: el.shape, ar: el.ar, w: el.w, h: el.h };
    el.shape = shape;
    el.ar = spec.ar;
    // In flow the same area-preserving size, then smaller, with the LAYOUT
    // as the judge; and the shape handed back if none of them leaves the
    // copy room, rather than committed as a picture that cannot be drawn.
    if (imageInFlow(el)) {
      const want0 = Math.sqrt(was.w * was.h * spec.ar);
      for (let k = 0; k <= 12; k++) {
        const box = frameSize(el, want0 * (1 - k * 0.06));
        if (box.w < insetMinW(el) - 0.5 && k) break;
        el.w = box.w; el.h = box.h;
        if (!textSweep(liveInsets()).overflow) {
          syncImageControls();
          render();
          return;
        }
      }
      Object.assign(el, was);
      imgRefused = true;
      syncImageControls();
      render();
      return;
    }
    // Keep the frame's AREA across a shape change, so the picture carries the
    // same visual weight rather than growing or shrinking as the shapes are
    // cycled -- keeping the WIDTH turns an 840 landscape into an 840 square,
    // which is half as big again and usually has nowhere to go. A HELD frame
    // has no area worth keeping and starts from the shape's own size.
    const want = el.placed ? Math.sqrt(was.w * was.h * spec.ar) : spec.w;
    // That size, then smaller, through the one search -- which is what makes
    // "choose a smaller shape" a real answer to a held photograph rather
    // than advice that lands it back where it was. A placed frame keeps its
    // vertical centre; a held one is looked for in the room above or below
    // the type, exactly as a fresh upload is.
    const fit = fitInset(el, want, imageKeepOut(el), el.placed ? cy : null);
    if (fit) {
      Object.assign(el, fit, { placed: true });
      syncImageControls();
      render();
      return;
    }
    // Nothing of this shape fits: hold it at the shape's own size and say so.
    const box = frameSize(el, spec.w);
    el.w = box.w; el.h = box.h;
    el.placed = false;
    syncImageControls();
    render();
  }

  // The social comment's one size control. Width is what the writer sets;
  // the height is the file's business, always.
  function setSocialWidth(w) {
    const el = insets.social;
    if (!el) return;
    resizeTo(el, w, el.placed ? el.y + el.h / 2 : null);
  }

  // Back to the proportions it arrived with: the measure's width, the
  // file's own aspect and no zoom. This is the undo for a zoom that cropped
  // something off, which is why it resets the pan too.
  function resetSocial() {
    const el = insets.social;
    if (!el) return;
    el.scaleMultiplier = 1;
    el.panX = 0;
    el.panY = 0;
    resizeTo(el, imageMaxW(), null);
  }

  // Take a width, derive the height, and put the frame down again -- the one
  // path a slider, a Reset and a corner handle all share. A size with
  // nowhere to go is refused rather than drawn over the type.
  function resizeTo(el, w, nearY) {
    const was = { w: el.w, h: el.h };
    const box = frameSize(el, w);
    el.w = box.w; el.h = box.h;
    if (imageInFlow(el)) {
      if (box.w <= was.w || !textSweep(liveInsets()).overflow) {
        syncImageControls();
        render();
        return true;
      }
      el.w = was.w; el.h = was.h;
      imgRefused = true;
      syncImageControls();
      render();
      return false;
    }
    const fit = fitInset(el, box.w, imageKeepOut(el), nearY);
    if (fit) Object.assign(el, fit, { placed: true });
    else el.placed = false;
    syncImageControls();
    render();
    return !!fit;
  }

  function wireImageControls() {
    for (const kind of INSET_KINDS) {
      const el = insetEls(kind);
      if (!el.group) continue;
      el.file.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        // Clear it, or choosing the same file again fires no change at all.
        e.target.value = '';
        if (f) loadInsetFile(kind, f);
      });
      el.remove.addEventListener('click', () => {
        insets[kind] = null;
        if (insetSel === kind) { insetSel = null; adjusting = false; }
        imgRefused = false;
        syncImageControls();
        render();
      });
      el.zoom.addEventListener('input', () => {
        const pic = insets[kind];
        if (!pic) return;
        pic.scaleMultiplier = parseFloat(el.zoom.value);
        render();
      });
      if (el.adjust) {
        // The second editing mode, given a name. Double-click and
        // Shift-drag stay as the accelerators they always were.
        el.adjust.addEventListener('click', () => {
          if (!insets[kind]) return;
          insetSel = kind;
          select(-1);
          setAdjust(!adjusting);
          syncImageControls();
          render();
        });
      }
      if (el.shape) {
        el.shape.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b) setImageShape(b.dataset.v);
        });
      }
      if (el.width) {
        el.width.addEventListener('input', () => setSocialWidth(parseFloat(el.width.value)));
      }
      if (el.reset) el.reset.addEventListener('click', resetSocial);
    }
    syncImageControls();
  }

  /* ---------- the inset pictures on the overlay ---------- */

  // Each frame is a node in the SAME SVG layer the bubbles use, which is
  // what makes it clickable wherever it is: hit-testing belongs to the
  // overlay, not to the order things were painted in, so a picture can
  // never be stuck behind the type. One node per picture, created once and
  // then only updated -- replacing it on every render would drop keyboard
  // focus and tear up the pointer capture holding a drag together.
  const CORNERS = ['nw', 'ne', 'se', 'sw'];
  const imgHit = { photo: null, social: null };
  const imgHandles = { photo: null, social: null };

  function makeImageHit(kind) {
    const g = document.createElementNS(SVGNS, 'g');
    const r = document.createElementNS(SVGNS, 'rect');
    r.setAttribute('class', 'image-hit-rect');
    g.appendChild(r);
    g.addEventListener('pointerdown', (e) => onImageDown(kind, null, e));
    g.addEventListener('pointermove', onImageMove);
    g.addEventListener('pointerup', onImageUp);
    g.addEventListener('pointercancel', onImageUp);
    g.addEventListener('dblclick', (e) => {
      e.preventDefault();
      insetSel = kind;
      setAdjust(true);
      syncImageControls();
      render();
    });
    imgHandles[kind] = CORNERS.map((c) => {
      const h = document.createElementNS(SVGNS, 'rect');
      h.setAttribute('class', 'image-handle is-' + c);
      h.dataset.corner = c;
      h.addEventListener('pointerdown', (e) => onImageDown(kind, c, e));
      h.addEventListener('pointermove', onImageMove);
      h.addEventListener('pointerup', onImageUp);
      h.addEventListener('pointercancel', onImageUp);
      g.appendChild(h);
      return h;
    });
    return g;
  }

  const HANDLE = 34;        // the hit size of a corner, in canvas pixels

  function syncImageLayer() {
    for (const kind of INSET_KINDS) {
      const f = frameOf(insets[kind]);
      if (!f) {
        if (imgHit[kind]) {
          imgHit[kind].remove();
          imgHit[kind] = null;
          imgHandles[kind] = null;
        }
        continue;
      }
      if (!imgHit[kind]) {
        imgHit[kind] = makeImageHit(kind);
        bubbleLayer.appendChild(imgHit[kind]);
      }
      const node = imgHit[kind];
      const dragging = imageDrag && imageDrag.kind === kind;
      let cls = 'image-hit is-' + kind;
      if (insetSel === kind) cls += adjusting ? ' is-adj' : ' is-sel';
      if (dragging && imageDrag.slots) cls += ' is-flow';
      if (dragging && imageDrag.blocked) cls += ' is-blocked';
      if (node.getAttribute('class') !== cls) node.setAttribute('class', cls);
      // In flow the frame cannot follow the pointer on the canvas -- its y
      // is the layout's -- so the OVERLAY carries the drag: the outline
      // moves with the hand while the guide says which boundary it will
      // land on, and the canvas is not repainted until it does.
      const ox = dragging && imageDrag.slots ? imageDrag.dx || 0 : 0;
      const oy = dragging && imageDrag.slots ? imageDrag.dy || 0 : 0;
      const r = node.firstChild;
      r.setAttribute('x', String(f.x0 + ox));
      r.setAttribute('y', String(f.y0 + oy));
      r.setAttribute('width', String(f.w));
      r.setAttribute('height', String(f.h));
      imgHandles[kind].forEach((h, i) => {
        const c = CORNERS[i];
        const hx = ((c === 'nw' || c === 'sw') ? f.x0 : f.x1) + ox;
        const hy = ((c === 'nw' || c === 'ne') ? f.y0 : f.y1) + oy;
        h.setAttribute('x', String(hx - HANDLE / 2));
        h.setAttribute('y', String(hy - HANDLE / 2));
        h.setAttribute('width', String(HANDLE));
        h.setAttribute('height', String(HANDLE));
      });
    }
  }

  // Resize about the OPPOSITE corner, keeping the picture's own aspect: the
  // width leads and the height follows it, so a diagonal drag cannot
  // distort the frame -- and a screenshot keeps the file's proportions for
  // the same reason a photograph keeps its shape's. Refused rather than
  // clamped when the result would not be legal, which is what stops a
  // corner being dragged through the headline.
  function resizeFrame(el, corner, dx, dy, ko) {
    if (!el) return false;
    const west = corner === 'nw' || corner === 'sw';
    const want = el.w + (west ? -dx : dx);
    // In flow what judges a size is the layout rather than a keep-out: a
    // frame that no longer leaves the copy room is refused, exactly as a
    // drag into the type is.
    if (imageInFlow(el)) {
      const box = frameSize(el, want);
      const w0 = el.w, h0 = el.h;
      el.w = box.w; el.h = box.h;
      // SMALLER is always allowed, whether or not it fits yet: shrinking is
      // how a writer answers "no room", and a smaller band can only free
      // space. Growing has to earn it -- a size that leaves the copy nowhere
      // is refused rather than drawn over the type or the lockup.
      if (box.w <= w0) return true;
      if (textSweep(liveInsets()).overflow) { el.w = w0; el.h = h0; return false; }
      return true;
    }
    // A HELD frame has no position to resize about -- but shrinking it is
    // exactly how a writer answers "no room", so the size is taken and
    // tryPlace() puts it down on the next render if it now fits.
    if (!el.placed) {
      const box = frameSize(el, want);
      el.w = box.w; el.h = box.h;
      return true;
    }
    const north = corner === 'nw' || corner === 'ne';
    // Vertically the OPPOSITE corner is the anchor, as it always was.
    // Horizontally the TEXT is: a centred frame grows about the card's axis
    // and a left-aligned one rightward off the copy's left edge, so no
    // resize can walk the picture out of the composition.
    const ay = north ? el.y + el.h : el.y;
    const box = frameSize(el, want);
    const x = insetAnchorX(box.w);
    const y = north ? ay - box.h : ay;
    const f = frameAt(x, y, box.w, box.h);
    if (!imageLegal(f, ko)) return false;
    el.x = x; el.y = y; el.w = box.w; el.h = box.h;
    return true;
  }

  // Is this drag choosing an insertion point rather than a position?
  function flowDrag() { return !!(imageDrag && imageDrag.slots); }

  // The insertion points, one y each, measured with the bands OUT of the
  // flow so the candidates cannot move as the frame does -- the same reason
  // keepOut() is snapshotted at pointerdown. Each is midway between the ink
  // above the boundary and the ink below it; the last is the copy's own
  // bottom, because nothing follows it.
  function slotBoundaries() {
    const l = textSweep([]);
    const m = metrics(BODY, l.bodySize);
    const hm = metrics(textHeadStyle(), l.size);
    // THE PROBE AND THE LIVE CARD DO NOT SHARE A FRAME once Place can move
    // the block: the band-less layout has more slack than the one the writer
    // is looking at, so it centres lower. The whole computation is therefore
    // done in the probe's own UNSHIFTED coordinates -- which is also what the
    // band-top fallbacks below are already in -- and the LIVE card's shift is
    // added at the end, so a drop lands on the boundary the pointer is over.
    // The fallbacks read the BAND rather than TEXT_TOP, because the head of
    // the stack moves with the lockup on a brand that puts the mark at the
    // opposite end; `l.rawTop` is that head, pre-shift, which is the frame
    // this whole computation is in.
    const un = (y) => y - l.shiftY;
    const head = l.headBaselines.map(un);
    const bl = l.bodyBaselines.map(un);
    const top0 = l.rawTop;
    const headInk = head.length ? head[head.length - 1] + hm.descent : top0;
    const ys = [];
    l.bodyStarts.forEach((isFirst, i) => {
      if (!isFirst) return;
      const top = bl.length ? bl[i] - m.ascent : top0;
      const above = i > 0 ? bl[i - 1] + m.descent : headInk;
      ys.push(i === 0 && !head.length ? top0 : (above + top) / 2);
    });
    if (!ys.length) ys.push(headInk);
    ys.push(bl.length ? bl[bl.length - 1] + m.descent : headInk);
    const live = (lastLayout && lastLayout.shiftY) || 0;
    return live ? ys.map((y) => y + live) : ys;
  }

  function nearestSlot(ys, y) {
    let best = 0;
    for (let k = 1; k < ys.length; k++) {
      if (Math.abs(ys[k] - y) < Math.abs(ys[best] - y)) best = k;
    }
    return best;
  }

  function onImageDown(kind, corner, e) {
    const el = insets[kind];
    if (!el || !frameOf(el)) return;
    e.preventDefault();
    e.stopPropagation();
    select(-1);                       // one selection on the card at a time
    if (insetSel !== kind) { insetSel = kind; adjusting = false; }
    imgRefused = false;
    const p = clientToCanvas(e.clientX, e.clientY);
    // Shift, or the adjust mode the toggle and a double-click turn on, pans
    // the photograph inside the frame instead of moving the frame -- the
    // bubble's own rule, so the two behave the same way.
    const pan = !corner && (adjusting || e.shiftKey);
    imageDrag = {
      kind, corner, x0: p.x, y0: p.y, dx: 0, dy: 0,
      fx: el.x, fy: el.y, fw: el.w, fh: el.h,
      panX0: el.panX, panY0: el.panY,
      moved: false, blocked: false,
      pan,
      // A move on a text card picks a BOUNDARY, not a position.
      slots: (!corner && !pan && imageInFlow(el)) ? slotBoundaries() : null,
      slot: null,
      at0: imageAt(el),
      keepout: imageKeepOut(el),
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    syncImageControls();
    render();
  }

  function onImageMove(e) {
    if (!imageDrag) return;
    const el = insets[imageDrag.kind];
    if (!el) return;
    const p = clientToCanvas(e.clientX, e.clientY);
    const dx = p.x - imageDrag.x0;
    const dy = p.y - imageDrag.y0;
    if (!imageDrag.moved && Math.hypot(dx, dy) < 3) return;
    imageDrag.moved = true;
    imageDrag.dx = dx;
    imageDrag.dy = dy;
    if (imageDrag.slots) {
      // The pointer decides, which is the most direct reading of "the
      // nearest valid boundary": the outline follows the hand and the guide
      // moves to whichever boundary it is closest to.
      imageDrag.slot = nearestSlot(imageDrag.slots, p.y);
      render();
      return;
    }
    if (imageDrag.pan) {
      const f = frameOf(el);
      panBy(el, { minX: f.x0, maxX: f.x1, minY: f.y0, maxY: f.y1 },
            dx, dy, imageDrag.panX0, imageDrag.panY0);
    } else if (imageDrag.corner) {
      el.x = imageDrag.fx; el.y = imageDrag.fy;
      el.w = imageDrag.fw; el.h = imageDrag.fh;
      const ok = resizeFrame(el, imageDrag.corner, dx, dy, imageDrag.keepout);
      imageDrag.blocked = !ok;
    } else {
      // Vertical only: placeFrame takes its x from the anchor, so dx moves
      // nothing. The picture belongs to the composition horizontally.
      const spot = placeFrame(0, imageDrag.fy + dy, el.w, el.h, imageDrag.keepout);
      imageDrag.blocked = !spot;
      if (spot) { el.x = spot.x; el.y = spot.y; }
    }
    render();
  }

  function onImageUp(e) {
    if (!imageDrag) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    const flow = imageDrag.slots && imageDrag.slot !== null ? imageDrag : null;
    const el = insets[imageDrag.kind];
    imageDrag = null;
    if (flow && el) {
      // Commit the boundary, then let the layout rule on it. A move that
      // will not fit gives the picture its PREVIOUS boundary back rather
      // than leaving it held: a placement that worked is not destroyed by
      // one that did not.
      el.at = flow.slot;
      render();
      if (lastLayout && (lastLayout.held || []).includes(el.kind)) {
        el.at = flow.at0;
        imgRefused = true;
        render();
      }
    }
    syncImageControls();
    render();
  }

  /* ---------- image bubbles ---------- */

  function bubbleBox(b) {
    return { minX: b.cx - BUBBLE_R, maxX: b.cx + BUBBLE_R,
             minY: b.cy - BUBBLE_R, maxY: b.cy + BUBBLE_R };
  }

  function drawBubble(b) {
    if (!b || !b.img) return;

    // The ring is a solid white DISC under the photo, not a stroke over it,
    // and that is what keeps the outer edge clean. Stroking over an image
    // clipped at the same radius composites the edge pixel twice: the clip
    // leaves it part photo and part background, and the ring's own
    // antialiasing then puts only partial white on top. Where the photo is
    // dark the leftover reads as a grey halo around the circle: on a near
    // black photo over the flat background, 359 pixels below the background
    // level, the worst of them 61 to 76 levels down, and the ring itself
    // eaten back to 4.54 of its 5.5px. Filling first means the only thing
    // that ever meets the background is white -- no fringe pixels at all,
    // and the ring measures 5.43 against the reference card's own 5.79.
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.cx, b.cy, BUBBLE_R, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    // The aperture: 216.5 - 5.5 = 211, exactly where the stroke's inner edge
    // used to fall, so the visible photo is unchanged -- byte for byte, every
    // pixel inside r 209 hashes the same as before. The photo's antialiased
    // edge now lands on white instead of on the background, which is the
    // whole point.
    ctx.beginPath();
    ctx.arc(b.cx, b.cy, BUBBLE_R - BUBBLE_RING, 0, Math.PI * 2);
    ctx.clip();
    // Canvas state, so it is set inside the save: touching it globally would
    // change how the background photo resamples on every existing card. The
    // photo is drawn in one pass straight from the decoded original -- no
    // intermediate canvas, no pre-scaled copy -- because a step-down pre-pass
    // measurably loses contrast below Nyquist (0.93 -> 0.89 at a 6.5px period,
    // 0.84 -> 0.73 at 3.25px) and softens exactly what it is meant to save.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawPanelImage(b, bubbleBox(b));
    ctx.restore();
  }

  function drawBubbles() {
    for (const b of bubbles) drawBubble(b);
  }

  /* ---------- text measuring ---------- */

  function setFont(family, weight, size, italic) {
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
  }

  /* ---------- spacing: three controls that do not move each other ---------- */

  // What the browser actually does, not what it claims to expose: a property
  // can exist and still not reach measureText or the raster. Probed once, in a
  // scratch context, so the real one is never left in a probe state.
  const CAP = (() => {
    const g = document.createElement('canvas').getContext('2d');
    g.font = '700 100px serif';
    const plain = g.measureText('a b').width;
    let wordSpacing = false, letterSpacing = false, fontKerning = false;
    try { g.wordSpacing = '20px'; wordSpacing = Math.abs(g.measureText('a b').width - plain - 20) < 0.5; }
    catch (e) { /* unsupported */ }
    try { g.wordSpacing = '0px'; } catch (e) { /* noop */ }
    try { g.letterSpacing = '10px'; letterSpacing = Math.abs(g.measureText('a b').width - plain - 30) < 0.5; }
    catch (e) { /* unsupported */ }
    try { g.letterSpacing = '0px'; } catch (e) { /* noop */ }
    try {
      g.fontKerning = 'normal'; const on = g.measureText('AV').width;
      g.fontKerning = 'none'; const off = g.measureText('AV').width;
      g.fontKerning = 'auto'; fontKerning = on !== off;
    } catch (e) { /* unsupported */ }
    return { wordSpacing, letterSpacing, fontKerning, wordSpacingNative: wordSpacing };
  })();

  // The font's own advance for a space, measured directly. Deliberately not
  // width('a a') - width('aa'): that subtraction also carries whatever kern
  // the font applies between the probe letters. Spacing is zeroed first or the
  // reading would include a letterSpacing unit, and restored after.
  const spaceCache = new Map();
  function baseSpace(family, weight, size, italic) {
    const key = `${italic ? 'i' : 'n'}|${weight}|${size}|${family}`;
    let v = spaceCache.get(key);
    if (v !== undefined) return v;
    const hasLS = 'letterSpacing' in ctx, hasWS = 'wordSpacing' in ctx;
    const ls = ctx.letterSpacing, ws = ctx.wordSpacing;
    if (hasLS) ctx.letterSpacing = '0px';
    if (hasWS) ctx.wordSpacing = '0px';
    setFont(family, weight, size, italic);
    v = ctx.measureText(' ').width;
    if (hasLS) ctx.letterSpacing = ls;
    if (hasWS) ctx.wordSpacing = ws;
    spaceCache.set(key, v);
    return v;
  }

  // The advance a space should end up with, in px. A null wordSpace means
  // the face's own, which is what leaves CSS and the canvas measuring alike.
  function wordAdvance(st, size) {
    if (st.wordSpace === null) return baseSpace(st.family, st.weight, size, st.italic);
    return (st.wordSpace !== undefined ? st.wordSpace : 0.2) * size;
  }

  // Sets font, tracking, word spacing and kerning together, so a measurement
  // can never be taken under different settings than the drawing.
  // THE WEIGHT MAY TRAVEL WITH THE SIZE, which is a brand's choice and is
  // read HERE, in the single place the canvas picks a face -- so wrapping,
  // the size sweep, faceBand(), the meme strips and the export all agree
  // without one of them being told separately. With no `weightAt` this is
  // `st.weight`, the expression it replaced.
  function styleWeight(st, size) {
    return st.weightAt ? st.weightAt(size) : st.weight;
  }

  function setStyle(st, size) {
    setFont(st.family, styleWeight(st, size), size, st.italic);
    if (CAP.fontKerning) ctx.fontKerning = 'normal';
    if (CAP.letterSpacing) ctx.letterSpacing = `${(st.tracking * size).toFixed(3)}px`;
    if (CAP.wordSpacing) {
      // letterSpacing has already been added to the space glyph; subtract it
      // back out so tracking moves letters only.
      ctx.wordSpacing = `${wordSpacingPx(st, size).toFixed(3)}px`;
    } else if ('wordSpacing' in ctx) {
      // Fallback path: the gaps are placed by hand, so nothing may be added
      // to the space glyph on top of them.
      ctx.wordSpacing = '0px';
    }
  }

  // The px value the overlay needs for the same result. CSS word-spacing and
  // letter-spacing treat the space glyph exactly as Canvas does.
  function wordSpacingPx(st, size) {
    return wordAdvance(st, size) - baseSpace(st.family, st.weight, size, st.italic)
         - (CAP.letterSpacing ? st.tracking * size : 0);
  }

  // Width of a whole line under the current style. Without native word
  // spacing the gaps are added here, so wrapping measures what gets drawn.
  function measureLine(text, st, size) {
    setStyle(st, size);
    if (CAP.wordSpacing) return ctx.measureText(text).width;
    const words = text.split(' ');
    if (words.length === 1) return ctx.measureText(text).width;
    let w = 0;
    for (const word of words) w += ctx.measureText(word).width;
    return w + (words.length - 1) * wordAdvance(st, size);
  }

  /* ---------- rich text: paragraphs and emphasis ---------- */

  // A rich block is read as paragraphs, each a string plus ONE STYLE FLAG PER
  // CHARACTER. Flags rather than a list of runs is what keeps everything else
  // index-based: wrap(), breakOps(), sliceLines() and the hang all work on
  // character positions, and the measure of a slice is the sum of the runs
  // inside it.
  //
  // A paragraph is a DOM boundary -- a block child or a <br>, which is what
  // the browser makes when Enter is pressed -- and deliberately not a newline
  // character. The body is the one block the overlay wraps for itself, so a
  // newline inside a text node would be a break the canvas never chose.
  const BLOCK_TAG = /^(div|p|li|ul|ol|h[1-6]|section|article)$/;
  const BOLD_TAG = /^(b|strong)$/;
  const ITALIC_TAG = /^(i|em)$/;
  const MARK_TAG = /^mark$/;

  function blockParas(el) {
    return (el && el.dataset && el.dataset.paras) ? paragraphsOf(el) : inlineParas(el);
  }

  // A block that takes paragraphs is read the way the BROWSER lays it out,
  // because here the overlay is the layout: the canvas has to reproduce the
  // line boxes CSS makes, or the caret sits away from the glyphs.
  //
  // Two kinds of break, and they are not the same thing:
  //   a top-level block element is a PARAGRAPH  -> its own line, plus the gap
  //   a \n inside one is a HARD LINE BREAK      -> its own line, no gap
  // The \n is a real character, which is what Chrome writes for Shift+Enter
  // under white-space: pre-wrap, and what every offset in this engine counts
  // -- locate(), caretOffset(), proofReplace() and the per-character emphasis
  // flags all work on characters, and a <br> element contributes none. The
  // normaliser turns any <br> that is not an empty paragraph's filler into
  // one, so nothing below has to know about the element at all.
  function readNode(n, into, em) {
    if (n.nodeType === Node.TEXT_NODE) {
      into.text += n.data;
      for (let i = 0; i < n.data.length; i++) into.flags.push(em);
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const tag = n.tagName.toLowerCase();
    if (tag === 'br') return;
    const next = em | (BOLD_TAG.test(tag) ? EM_BOLD : 0)
               | (ITALIC_TAG.test(tag) ? EM_ITALIC : 0)
               | (MARK_TAG.test(tag) ? EM_MARK : 0);
    for (const k of n.childNodes) readNode(k, into, next);
  }

  function paragraphsOf(el) {
    const paras = [];
    let run = null;
    const flush = () => { if (run) { paras.push(run); run = null; } };
    for (const child of el.childNodes) {
      const block = child.nodeType === Node.ELEMENT_NODE
                 && BLOCK_TAG.test(child.tagName.toLowerCase());
      if (block) {
        flush();
        // An empty block is a blank line, counted ONCE. Counting the break
        // inside it and the one after it was what made <div><br></div> cost
        // two lines on the canvas where the overlay drew one.
        // A checkbox item's state is an attribute on the paragraph itself,
        // because that is the one place it survives being reordered, cut
        // and pasted, or carried through getState(). sanitiseRich() keeps
        // it for this block alone.
        const para = { text: '', flags: [], checked: child.dataset
                       ? child.dataset.checked === '1' : false };
        for (const k of child.childNodes) readNode(k, para, 0);
        paras.push(para);
        continue;
      }
      if (!run) run = { text: '', flags: [] };
      readNode(child, run, 0);
    }
    flush();
    if (!paras.length) paras.push({ text: '', flags: [] });
    return paras;
  }

  // Every other block: no paragraphs, so a newline is a space and a break
  // element only ends a run that blockRich() joins back up again.
  //
  // IT NEVER KEEPS A NEWLINE, and that is load-bearing rather than tidy.
  // The overlay holds BOTH kinds of break as a newline -- the writer's own
  // and the ones `syncEditableBreaks()` wrote for the canvas -- and they
  // cannot be told apart by looking at it. Keeping them here is exactly the
  // regression this engine has already made once: an automatic break came
  // back as a deliberate one on the next read and froze, so the lines
  // stopped reflowing as the writer typed. The distinction lives in the
  // MODEL below instead.
  function inlineParas(el) {
    const paras = [];
    let cur = { text: '', flags: [] };
    const add = (t, em) => {
      cur.text += t;
      for (let i = 0; i < t.length; i++) cur.flags.push(em);
    };
    const brk = () => { paras.push(cur); cur = { text: '', flags: [] }; };
    const walk = (node, em) => {
      for (const n of node.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) { add(n.data.replace(/\n/g, ' '), em); continue; }
        if (n.nodeType !== Node.ELEMENT_NODE) continue;
        const tag = n.tagName.toLowerCase();
        if (tag === 'br') { brk(); continue; }
        if (BLOCK_TAG.test(tag)) {
          if (cur.text) brk();
          walk(n, em);
          brk();
          continue;
        }
        walk(n, em | (BOLD_TAG.test(tag) ? EM_BOLD : 0)
                | (ITALIC_TAG.test(tag) ? EM_ITALIC : 0)
                | (MARK_TAG.test(tag) ? EM_MARK : 0));
      }
    };
    walk(el, 0);
    if (cur.text || !paras.length) paras.push(cur);
    while (paras.length > 1 && !paras[paras.length - 1].text.trim()) paras.pop();
    return paras;
  }

  /* ---------- THE MODEL, for a block that takes the writer's own breaks ----
   *
   * AUTOMATIC WRAPPING IS A RENDERING DECISION, NOT A CONTENT MUTATION, and
   * this is the machinery that keeps it one. PORTED from the Cooking Club
   * engine (`social-templates/food/app.js`), whose comments carry the
   * measurements, because the alternative is finding the same bug twice --
   * and this engine has now found it once.
   *
   * `clean` is the writer's own characters: a newline in it is a HARD break,
   * one they typed, and there are no soft breaks in it at all. `display` is
   * what the overlay actually holds -- the same string with the canvas's
   * chosen soft breaks swapped in for spaces by `syncEditableBreaks()`,
   * which is LENGTH-PRESERVING and so leaves every caret offset 1:1 and the
   * per-character emphasis flags aligned.
   *
   * The two cannot be told apart by looking at the overlay: both kinds of
   * break are a newline, because a newline is the only character CSS breaks
   * on (U+2028 and U+2029 were measured in Chromium and render nothing).
   * Keeping the clean text as the model is the whole of the distinction.
   */
  const breakModels = new Map();

  function breakModel(el) {
    let m = breakModels.get(el);
    if (!m) {
      const t = el.textContent || '';
      m = { clean: t, display: t };
      breakModels.set(el, m);
    }
    return m;
  }

  // The overlay was rewritten wholesale -- a card loaded, the punctuation
  // tidy on blur, the proofreader's Accept -- so the model starts again
  // from what is now on screen. Any newline in it at that moment is the
  // writer's: a soft break is only ever written by the render below, and
  // `reseedBreaks()` runs before one.
  function reseedBreaks(el) {
    if (!el || !el.dataset || !el.dataset.breaks) return;
    const t = el.textContent || '';
    breakModels.set(el, { clean: t, display: t });
  }

  // The writer edited the overlay, so the model has to follow. The edit is
  // recovered as a splice -- longest common prefix, longest common suffix --
  // and applied to the model at the same offsets, which works because
  // `display` and `clean` are the same length.
  //
  // The subtle cases come out right by construction. Backspacing at the
  // start of a SOFT-wrapped line deletes a newline from the display and so a
  // space from the model, joining the two words; doing it at the start of a
  // HARD break deletes the newline from both, taking the break out. Typing,
  // selection-replace, paste and undo are all just splices too.
  function syncBreakModel(el) {
    if (!el || !el.dataset || !el.dataset.breaks) return;
    const m = breakModel(el);
    const now = el.textContent || '';
    if (now === m.display) return;
    if (m.clean.length !== m.display.length) {      // should be impossible
      m.clean = now.replace(/\n/g, ' ');
      m.display = now;
      return;
    }
    const max = Math.min(m.display.length, now.length);
    let a = 0;
    while (a < max && m.display[a] === now[a]) a++;
    let b = 0;
    while (b < max - a && m.display[m.display.length - 1 - b] === now[now.length - 1 - b]) b++;
    m.clean = m.clean.slice(0, a) + now.slice(a, now.length - b)
            + m.clean.slice(m.clean.length - b);
    m.display = now;
  }

  // THE CARD'S CONTENT IS THE MODEL'S MARKUP, never the overlay's. The
  // emphasis has to survive, so this is the block's own markup with the
  // MODEL's characters written into its text nodes -- length-preserving, so
  // every tag lands exactly where it did. Without it `getState()` would
  // store the soft breaks the canvas wrote, and a card would come back from
  // the store with yesterday's wrapping frozen into it: the save is the one
  // place the rendering decision could still leak into the content.
  function cleanHTML(el) {
    if (!el) return '';
    if (!el.dataset || !el.dataset.breaks) return el.innerHTML;
    const m = breakModel(el);
    if (m.clean === m.display) return el.innerHTML;
    if (m.clean.length !== m.display.length) return el.innerHTML;
    const copy = el.cloneNode(true);
    const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    let at = 0;
    let node;
    while ((node = walk.nextNode())) {
      const len = node.data.length;
      node.data = m.clean.slice(at, at + len);
      at += len;
    }
    return at === m.clean.length ? copy.innerHTML : el.innerHTML;
  }

  // One block's words and emphasis. A block that does not take paragraphs
  // joins them with a space: Enter is prevented there, but the browser can
  // still leave a <br> behind, and that must not become a line the canvas
  // never chose.
  function blockRich(el) {
    const paras = blockParas(el);
    const one = paras.length === 1 ? paras[0] : null;
    const joined = one || (() => {
      const text = paras.map((x) => x.text).join(' ');
      const flags = [];
      paras.forEach((x, i) => { if (i) flags.push(0); for (const f of x.flags) flags.push(f); });
      return { text, flags };
    })();
    // A block that takes the writer's own breaks is read from the MODEL, not
    // from the overlay: the overlay's newlines include the ones the canvas
    // wrote for itself, and reading those back is what froze the lines. The
    // flags above are kept as they are -- the two strings are the same
    // length, so they still map one to one.
    if (el && el.dataset && el.dataset.breaks) {
      const m = breakModel(el);
      if (m.clean.length === joined.text.length) {
        return { text: m.clean, flags: joined.flags };
      }
    }
    return joined;
  }

  // Null when nothing is emphasised. That is not an optimisation but the
  // thing that keeps every existing card where it was: with no flags the
  // measuring and drawing take the single-font path they always took, down
  // to the textAlign the canvas is set to.
  function emFlags(flags) {
    return flags && flags.some((f) => f) ? flags : null;
  }

  // The flags for each wrapped line. Found rather than counted, because the
  // over-long-word path splits inside a word instead of at a space.
  function sliceFlags(text, flags, lines) {
    if (!flags) return null;
    const out = [];
    let at = 0;
    for (const ln of lines) {
      const idx = text.indexOf(ln, at);
      const from = idx < 0 ? at : idx;
      out.push(flags.slice(from, from + ln.length));
      at = from + ln.length;
    }
    return out;
  }

  // The faces a style can be set in, built once per style rather than per run.
  const variantCache = new WeakMap();
  function variants(st) {
    let v = variantCache.get(st);
    if (!v) { v = emVariants(st); variantCache.set(st, v); }
    return v;
  }

  // The width of a flagged string: the runs inside it, measured in their own
  // faces and added up. Kerning across a run boundary is lost, which is also
  // what the browser does across an element boundary -- so the canvas and the
  // overlay stay in agreement, which matters more here than the kern.
  function measureFlagged(text, flags, st, size) {
    if (!flags) return measureLine(text, st, size);
    const vs = variants(st);
    let w = 0, i = 0;
    while (i < text.length) {
      const f = flags[i] || 0;
      let j = i + 1;
      while (j < text.length && (flags[j] || 0) === f) j++;
      w += measureLine(text.slice(i, j), vs[f & EM_FACE], size);
      i = j;
    }
    return w;
  }

  /* ---------- optical margin alignment ---------- */

  // A line that begins with a quotation mark is optically indented: the mark
  // carries less weight than a letter and still takes its full advance --
  // 38.35px of it at the quote card's 65px, 0.59em in Source Sans 3 Black --
  // so the first letter sits well inside the lines below. The mark hangs
  // outside the block instead.
  //
  // What hangs is the advance IN PLACE, not the glyph measured alone: the
  // difference between the line and the line without its first character
  // carries the kerning and the letter-spacing between the mark and the
  // letter after it, which measuring the glyph on its own would miss.
  //
  // Opening marks only. The canvas can shift any line, but the invisible
  // overlay that carries the caret is one block: CSS can shift its first
  // line and not its last. An opening mark is on the first line, so it
  // mirrors exactly; correcting a closing mark would leave the caret about
  // half a character off the glyphs on every multi-line quote's last line.
  const HANG_OPEN = /^[\u201c\u2018"']/;

  function leadHang(text, st, size) {
    if (!text || !HANG_OPEN.test(text)) return 0;
    return measureLine(text, st, size) - measureLine(text.slice(1), st, size);
  }

  // DISPLAY TYPE IS ALIGNED BY ITS INK AND BODY COPY BY ITS PEN, which is
  // the Recipe card's rule and `optical()` is its implementation. A pen on
  // the box edge puts each line's INK wherever that line's first glyph
  // happens to carry its left side bearing -- measured on the Commercial
  // Break card, `W` 0, `C` 3, `p` 5, `O` 2, `D` 6 -- so three lines of one
  // headline started at three different x, and the two blocks in the coral
  // box started at two more, where the lockup beside them is ARTWORK and
  // starts at its ink. Taking the bearing off puts every line's ink on the
  // one edge.
  function opticalLeft(text, st, size) {
    if (!text) return 0;
    setStyle(st, size);
    // THE BEARING IS MEASURED FROM THE ALIGNMENT POINT, which is why the
    // alignment is set here rather than taken as it comes.
    // `actualBoundingBoxLeft` is the distance from the canvas's current
    // text origin to the left of the ink -- so under `textAlign = 'left'`
    // it is the first glyph's own side bearing, and under `'center'` it is
    // half the line's advance. Measured: a line read while the canvas was
    // still centred came back at 350px instead of 3, and `hangShift()`
    // moved it the whole way across the card.
    //
    // Reading it stale was reachable because `drawLine()` leaves the canvas
    // CENTRED on its way out, so only the FIRST line of a block was ever
    // measured under the alignment it is drawn in -- every line after it
    // took the previous line's leftover state. The faults that follows from
    // that are invisible until a block is both inkLeft and flagged, which is
    // the Commercial Break quote with a highlight in it. Every other caller
    // is unchanged, because they were already being measured left-aligned.
    const was = ctx.textAlign;
    ctx.textAlign = 'left';
    const left = ctx.measureText(text).actualBoundingBoxLeft;
    ctx.textAlign = was;
    return -left;
  }

  // The mirror of `opticalLeft`: how far a line's last glyph stops SHORT of
  // its advance. One caller, and a deliberate exception rather than a second
  // way of measuring -- see the eyebrow box, which is a label fitted to its
  // own letterforms rather than a box fitted to a line of display type.
  function opticalRight(text, st, size) {
    if (!text) return 0;
    setStyle(st, size);
    const was = ctx.textAlign;
    ctx.textAlign = 'left';
    const m = ctx.measureText(text);
    ctx.textAlign = was;
    return Math.max(0, m.width - m.actualBoundingBoxRight);
  }

  // Where the hang puts the line, which depends on what the block's edge IS.
  // Left-aligned, the edge is the box's left: the whole advance comes off, so
  // the first letter lands on it and the mark sits in the margin. Centred,
  // the edge is the centre axis: half comes off, which puts the body's
  // optical centre on the card's centre. Same rule, two references.
  //
  // It is also the ONE PLACE a line's x is decided -- `drawLine()`, the
  // proofreader's `textBoxes()` and the meme strips all read it -- so the
  // optical correction belongs here rather than becoming a second
  // mechanism those three would have to be kept in step with. It is gated
  // on `st.inkLeft`, which only the Commercial Break's three style boxes
  // set, so for every other style the expression is the one it replaced.
  function hangShift(text, st, size, left, flags) {
    const face = flags && flags.length ? variants(st)[(flags[0] || 0) & EM_FACE] : st;
    const hang = leadHang(text, face, size);
    // WHEN A LINE HANGS, THE OPTICAL EDGE IS ITS FIRST LETTER, not the mark
    // that hangs off it -- so the ink correction is measured on the line
    // WITHOUT that character. Measured on the Commercial Break quote: taken
    // on the mark, whose own bearing is 4px at 76, the first letter landed
    // at x 123 where every line under it inked at 128, which is precisely
    // the alignment the hang exists to produce. Taken on the letter, the
    // letter's ink lands on the box edge and the mark falls where it falls.
    // Only a line that both hangs AND is ink-aligned reaches this, which is
    // this card alone; every other expression is the one it always was.
    const inkOf = hang && st.inkLeft ? text.slice(1) : text;
    const ink = (st.inkLeft && left) ? opticalLeft(inkOf, face, size) : 0;
    if (!hang) return -ink;
    return (left ? -hang : -hang / 2) - ink;
  }

  // Draws one line, anchored either on the centre axis or on the left safe
  // edge. Alignment only chooses where the line starts -- the gaps inside it
  // are the style's own, never stretched to fill the measure.
  function drawLine(text, baseline, st, size, left, flags) {
    setStyle(st, size);
    const bl = boxLeft(st);
    // One place decides a line's x, so one place carries the hang.
    const hang = hangShift(text, st, size, left, flags);
    if (flags) {
      // Run by run, each in its own face. The advance is that run's own
      // measure, so the faces cannot drift apart along the line.
      const vs = variants(st);
      const total = measureFlagged(text, flags, st, size);
      let x = (left ? bl : centreX(st) - total / 2) + hang;
      ctx.textAlign = 'left';
      let i = 0;
      while (i < text.length) {
        const f = flags[i] || 0;
        let j = i + 1;
        while (j < text.length && (flags[j] || 0) === f) j++;
        const run = text.slice(i, j);
        setStyle(vs[f & EM_FACE], size);
        ctx.fillText(run, x, baseline);
        x += measureLine(run, vs[f & EM_FACE], size);
        i = j;
      }
      ctx.textAlign = 'center';
      return;
    }
    if (CAP.wordSpacing) {
      ctx.textAlign = left ? 'left' : 'center';
      ctx.fillText(text, (left ? bl : centreX(st)) + hang, baseline);
      return;
    }
    const words = text.split(' ');
    if (words.length === 1) {
      ctx.textAlign = left ? 'left' : 'center';
      ctx.fillText(text, (left ? bl : centreX(st)) + hang, baseline);
      return;
    }
    const gap = wordAdvance(st, size);
    const total = measureLine(text, st, size);
    setStyle(st, size);
    ctx.textAlign = 'left';
    let x = (left ? bl : centreX(st) - total / 2) + hang;
    for (let i = 0; i < words.length; i++) {
      ctx.fillText(words[i], x, baseline);
      x += ctx.measureText(words[i]).width + gap;
    }
    ctx.textAlign = 'center';
  }

  // Splits a token that is itself wider than the box. Without this a single
  // long word never breaks and runs straight off both edges of the card. Only
  // an over-long token is ever split, and only here: ordinary words are always
  // measured and drawn whole, so the font's shaping and kerning stay intact.
  function breakLongWord(word, maxWidth) {
    const pieces = [];
    let piece = '';
    for (const ch of word) {
      if (piece && ctx.measureText(piece + ch).width > maxWidth) {
        pieces.push(piece);
        piece = ch;
      } else {
        piece += ch;
      }
    }
    if (piece) pieces.push(piece);
    return pieces;
  }

  // Wrapping measures through measureLine, so the word spacing that will be
  // drawn is the word spacing lines are fitted against.
  // Every index at which a line may break: one whitespace character, which
  // the break consumes. Because exactly one character goes, the lines
  // rejoined with '\n' have the raw text's length and differ from it only at
  // whitespace positions -- which is what keeps the overlay's caret offsets
  // mapped one-to-one onto the canvas's glyphs.
  function breakOps(text) {
    const ops = [];
    for (let i = 0; i < text.length; i++) if (/\s/.test(text[i])) ops.push(i);
    return ops;
  }

  function sliceLines(text, breaks) {
    const lines = [];
    let start = 0;
    for (const b of breaks) { lines.push(text.slice(start, b)); start = b + 1; }
    lines.push(text.slice(start));
    return lines;
  }

  // Greedy wrap over the raw string. Whitespace is preserved exactly: a line
  // may carry a leading or trailing space when the user typed a run of them,
  // and the canvas centres it including that space -- which is precisely what
  // CSS does with white-space: pre-wrap, so the two agree.
  function wrap(text, st, size, maxWidth, flags) {
    setStyle(st, size);
    if (!text) return [];
    const ops = breakOps(text);
    const breaks = [];
    // One measure for the whole function, so a flagged string is wrapped
    // against the width it will actually be drawn at.
    const M = (a, b) => measureFlagged(text.slice(a, b),
                                       flags ? flags.slice(a, b) : null, st, size);
    let start = 0;
    let guard = 0;
    while (guard++ < 1000) {
      if (M(start, text.length) <= maxWidth) break;
      let chosen = -1;
      for (let k = 0; k < ops.length; k++) {
        const b = ops[k];
        if (b <= start) continue;
        if (M(start, b) <= maxWidth) chosen = b;
        else break;
      }
      if (chosen < 0) {
        // The first token is itself wider than the measure. Splitting inside
        // a word cannot be mirrored length-preservingly, so the overlay falls
        // back to the browser's own break-word for this block.
        let nextOp = -1;
        for (const b of ops) if (b > start) { nextOp = b; break; }
        const end = nextOp < 0 ? text.length : nextOp;
        setStyle(st, size);
        const pieces = breakLongWord(text.slice(start, end), maxWidth);
        const head = sliceLines(text, breaks).slice(0, -1);
        const rest = nextOp < 0 ? '' : text.slice(nextOp + 1);
        const tail = rest ? wrap(rest, st, size, maxWidth) : [];
        return [...head, ...pieces, ...tail];
      }
      breaks.push(chosen);
      start = chosen + 1;
    }
    return sliceLines(text, breaks);
  }

  // THE WRITER'S OWN BREAKS ARE SPLIT OUT FIRST and each piece is wrapped
  // on its own, which is `wrapBalanced()`'s shape in the Food engine's
  // card-core.js, ported with its reasoning: a hard break is never moved,
  // and splitting first is also what keeps the newline out of
  // `breakOps()`, whose `/\s/` matches it and would otherwise treat the
  // writer's break as an ordinary opportunity -- the bug that made Enter
  // unusable there.
  // ONE trailing empty piece is dropped, because under `pre-wrap` a break
  // at the very END of a block renders no line at all: measured in this
  // repository already, `"a\n"` is one line box and `"a\n\n"` is two. The
  // overlay is a character longer than the lines for it, which is what
  // `want` below carries to syncEditableBreaks().
  function hardSplit(text, flags) {
    const segs = [];
    let at = 0;
    for (const piece of String(text).split('\n')) {
      segs.push({ text: piece,
                  flags: flags ? flags.slice(at, at + piece.length) : null });
      at += piece.length + 1;
    }
    if (segs.length > 1 && segs[segs.length - 1].text === '') segs.pop();
    return segs;
  }

  // The wanted overlay string for a block that may hold hard breaks: the
  // canvas's own lines, plus back the trailing break it just dropped.
  function wantText(text, lines) {
    return lines.join('\n') + (/\n$/.test(String(text)) ? '\n' : '');
  }

  /* ---------- editorial line breaking ---------- */

  // Greedy wrapping -- take as many words as fit -- is what strands widows.
  // This pass is GATED: it does nothing unless the greedy result has a real
  // fault, because an over-eager engine is worse than none. Wholesale
  // rebalancing was measured and rejected: minimising line-length variance
  // turned a clean descending rag (984/861/638) into a zigzag (720/954/810).
  const TYPESET = {
    // A one-word last line this far under the longest line is a widow.
    widowFrac: 0.45,
    // Any last line this far under the longest is an orphan sliver.
    shortFrac: 0.30,
    // A single-word line that is NOT the last one reads as stranded when it
    // is this far under the longest. 0.60 catches "American" (46% of its
    // longest), "Downtown" (57%) and "Determined" (59%) while sparing
    // "Transforming" (66%), a long word filling a fair share of the measure.
    isolatedFrac: 0.60,
    // AND A SHORT INTERIOR LINE OF SEVERAL WORDS IS THE SAME FAULT, which
    // this pass could not see until it was asked to. The screenshot that
    // prompted it set "This is your headline / text. Notice / it kerns for
    // you." -- `text. Notice` is 56% of the longest and TWO words, so
    // `isolatedCount()` looked straight past it.
    //
    // 0.60 IS MEASURED, not carried over from the line above it because the
    // number looked familiar. Over a twenty-headline corpus the short
    // interiors that read as faults cluster at 0.47 to 0.58 -- "The recipe
    // is" 0.47, "A new era" 0.52, "A Decision on" 0.56, "text. Notice" 0.56,
    // "The best new" 0.58 -- and the ones that read correctly start at 0.66:
    // "Fifteen of the most" 0.70, "It took nine years to" 0.80, "He said no.
    // Then he said" 0.86, and every line of all six default cards (worst
    // interiors 0.91, 0.88, 0.93, 0.97 and 0.67). An eight-point gap with
    // nothing in it, so one threshold serves both word counts.
    midFrac: 0.60,
    // A step of SIZE has to earn itself, which is this repository's second
    // governing rule: never on a rounding difference, never to fill a line,
    // never on line count alone. A smaller size is spent only where it cures
    // a fault the chosen size cannot cure at its own line count AND lifts
    // the worst interior line by at least this much. The number is the
    // Commercial Break ladder's own `CB_HEAD_EVEN_GAIN`, because "what an
    // improvement has to be worth" should mean the same thing on both.
    // Measured, every step the corpus takes clears it several times over:
    // 0.56 -> 1.00, 0.52 -> 1.00, 0.58 -> 1.00, 0.47 -> 0.82.
    stepGain: 0.08,
    // AND A STEP TAKEN FOR AN EDITORIAL REASON IS BOUNDED, where one taken
    // to cure a FAULT is not. The difference is what the two are worth: a
    // short interior line is broken and is worth whatever it costs to fix,
    // which is why that walk runs to the floor as it always has; a sentence
    // split across a break merely reads less well than it could, so it may
    // spend ten points and no more. Ten is the Commercial Break headline's
    // whole ladder (88 to 78), the approved limit on what display type may
    // lose, and the same proportion of this card's own 90.
    //
    // Measured, that is exactly the line between the two cases in the
    // corpus. "This is your headline text. Notice it kerns for you." is six
    // points from its sentence-aligned setting and takes it. "She left the
    // show in 2019. Here is what she is doing now." is seventeen points from
    // its own, and at 90 it is already balanced (worst interior 0.88), so it
    // keeps the larger type and the split -- which is what "preserve the
    // largest approved font size when the composition is already balanced"
    // means when the two rules disagree.
    stepSpan: 10,
    // How hard a LEFT-aligned block is pushed toward a descending rag. The
    // term is a tiebreaker between arrangements the rest of the key cannot
    // separate, never a reason to re-break good copy -- see `raggedness()`.
    ragRise: 0.5,
    // "Dramatically uneven": no line may fall below this share of the longest.
    evenFloor: 0.45,
    // Enumeration ceiling; hitting it falls back to greedy untouched.
    maxCandidates: 4000,
    // Work ceiling, which is a different thing: maxCandidates counts
    // arrangements that SUCCEED, and on a headline too long to fit almost
    // none do -- the last line overruns the measure, so the path is dropped
    // without ever being counted. The walk is exponential in line count
    // (measured: 1.9M nodes at 9 lines, 11M at 10, 65M at 11, 383M at 12,
    // the last costing 65s for a single keystroke) so the result cap alone
    // never fires and typing freezes the page. Counting nodes bounds the
    // work itself. Every headline that actually gets typeset is far below
    // this: the heaviest real case measured is 133 nodes, so the ceiling is
    // ~150x the worst genuine need and changes no current output.
    maxNodes: 20000,
  };

  // Words that govern what follows, so a line should not end on one. This is
  // a real editorial convention, not a grammar model: it catches articles,
  // short prepositions, conjunctions and bare numerals, and cannot recognise
  // an arbitrary noun phrase.
  const PHRASE_WORDS = new Set([
    'a', 'an', 'the', 'of', 'to', 'in', 'at', 'on', 'for', 'and', 'or', 'but',
    'as', 'by', 'is', 'it', 'with', 'from', 'that', 'into', 'over', 'per',
  ]);
  function endsPhrase(word) {
    const w = String(word).toLowerCase().replace(/[^a-z0-9’']/g, '');
    return PHRASE_WORDS.has(w) || /^\d+$/.test(w);
  }

  // The fault that justifies rewrapping. A line ending on a function word is
  // a blemish ranked on below -- never a trigger, or good rags get destroyed.
  function lineFault(lines, widths) {
    if (lines.length < 2) return null;
    const longest = Math.max(...widths);
    const last = widths[widths.length - 1];
    if (!longest) return null;
    const oneWord = lines[lines.length - 1].trim().split(/\s+/).filter(Boolean).length === 1;
    if (oneWord && last < longest * TYPESET.widowFrac) return 'widow';
    if (last < longest * TYPESET.shortFrac) return 'short-last';
    if (isolatedCount(lines, widths)) return 'isolated';
    return null;
  }

  // Single-word lines stranded in the middle of the block. Looking only at
  // the last line let the widow fix trade one fault for another: clearing
  // "Today" produced an isolated "American" at 460px under a 990px line.
  function isolatedCount(lines, widths) {
    const longest = Math.max(...widths);
    if (!longest) return 0;
    let n = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      const n1 = lines[i].trim().split(/\s+/).filter(Boolean).length;
      if (n1 === 1 && widths[i] < longest * TYPESET.isolatedFrac) n++;
    }
    return n;
  }

  // SHORT INTERIOR LINES OF SEVERAL WORDS, which `isolatedCount()` cannot
  // see because it counts words before it measures. The two are deliberately
  // separate rather than one widened function: `isolated` is an existing
  // FAULT and is left exactly as it was, so every decision this engine has
  // ever made still stands, and this is the new question asked beside it.
  function shortMid(lines, widths) {
    const longest = Math.max(...widths);
    if (!longest) return 0;
    let n = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      const words = lines[i].trim().split(/\s+/).filter(Boolean).length;
      if (words > 1 && widths[i] < longest * TYPESET.midFrac) n++;
    }
    return n;
  }

  // THE WIDENED QUESTION, and it is a different thing from `lineFault()` on
  // purpose. `lineFault()` is the HARD FILTER inside the polish pass -- a
  // candidate carrying one of its faults is thrown away -- so widening it
  // would mean that copy with no cure for the new fault lost the cure it
  // already had for an old one. This is the TRIGGER instead: whether the
  // pass bothers to look, and whether the sweep considers a smaller size.
  // Nothing is ever filtered on it.
  function headFault(lines, widths) {
    return lineFault(lines, widths) || (shortMid(lines, widths) ? 'short-mid' : null);
  }

  // PUNCTUATION IS A PREFERRED PLACE TO BREAK, which is an editorial
  // convention and not a geometric one. No new break OPPORTUNITY is needed
  // for it -- punctuation attaches to the word in front of it, so `breakOps`
  // already offers the break after `text.` -- only a cost that prefers it.
  const SENT_END = /[.!?…]["”’')\]]*$/;
  function sentenceEnds(lines) {
    // Interior lines that finish a sentence. A break landing here is the one
    // a person would choose, so it is counted and MAXIMISED below.
    let n = 0;
    for (let i = 0; i < lines.length - 1; i++) if (SENT_END.test(lines[i].trim())) n++;
    return n;
  }
  function splitSentences(lines) {
    // Lines carrying a sentence end INSIDE them -- the screenshot's own
    // fault, `text. Notice`, where the full stop sits mid-line and the
    // sentence it closes runs on into the next one. Minimised.
    let n = 0;
    for (const l of lines) if (/[.!?…]["”’')\]]*\s+\S/.test(l.trim())) n++;
    return n;
  }

  // Summed squared shortfall from the longest line: penalises a short line
  // anywhere, not only at the end.
  //
  // THE SHAPE A BLOCK SHOULD MAKE DEPENDS ON HOW IT IS SET, which this was
  // blind to -- measured over the corpus, every centred headline and its
  // left-aligned twin came out with identical lines. Centred type is read as
  // a SILHOUETTE, so the symmetric shortfall above is right for it and is
  // left exactly as it was. Left-aligned type is read as a RAG down one
  // edge, where a line LONGER than the one above it is the thing that reads
  // badly; so the left case adds a small penalty for each such step, which
  // tilts the choice toward a descending rag without chasing one.
  //
  // It is deliberately small. The brief asks for a natural rag, not a
  // staircase, and this file already records that minimising variance
  // wholesale turned a clean descending rag (984/861/638) into a zigzag.
  function raggedness(widths, left) {
    const longest = Math.max(...widths);
    const base = widths.reduce((s, w) => s + ((longest - w) / BOX_W) ** 2, 0);
    if (!left) return base;
    let rise = 0;
    for (let i = 1; i < widths.length; i++) {
      if (widths[i] > widths[i - 1]) rise += ((widths[i] - widths[i - 1]) / BOX_W) ** 2;
    }
    return base + rise * TYPESET.ragRise;
  }

  // Every arrangement with the SAME line count whose lines all fit, pruned on
  // width. Breaks are indices into the raw string, so each candidate's lines
  // rejoin to exactly the user's characters. The line count is fixed, which
  // is what makes the chosen font size, the baselines and every gap
  // impossible to disturb.
  // THE MEASURE IS AN ARGUMENT, defaulting to the headline card's own BOX_W,
  // which is the shape the Food engine's port of this pass already took: this
  // card's quote is set in 996 and the headline card in 1000, and a hard-coded
  // measure would let a candidate overrun one of them. Every caller that
  // passes none evaluates the expression it always did.
  function breakCandidates(text, count, st, size, maxW) {
    const box = maxW || BOX_W;
    const ops = breakOps(text);
    if (count - 1 > ops.length) return [];
    const res = [];
    const cache = new Map();
    const width = (a, b) => {
      const key = a + ':' + b;
      let v = cache.get(key);
      if (v === undefined) { v = measureLine(text.slice(a, b), st, size); cache.set(key, v); }
      return v;
    };
    let capped = false;
    let budget = TYPESET.maxNodes;
    const walk = (start, left, acc, from) => {
      if (capped) return;
      if (--budget < 0 || res.length >= TYPESET.maxCandidates) { capped = true; return; }
      if (left === 1) {
        if (start < text.length && width(start, text.length) <= box) res.push([...acc]);
        return;
      }
      for (let k = from; k < ops.length; k++) {
        const b = ops[k];
        if (b <= start) continue;
        if (width(start, b) > box) break;     // longer prefixes only get wider
        walk(b + 1, left - 1, [...acc, b], k + 1);
      }
    };
    walk(0, count, [], 0);
    if (capped) return null;
    return res
      .map((breaks) => {
        const lines = sliceLines(text, breaks);
        return { lines, widths: lines.map((l) => measureLine(l, st, size)) };
      })
      // A break either side of a whitespace run would leave a blank line.
      .filter((c) => c.lines.every((l) => l.trim().length));
  }

  function polishLines(text, lines, st, size, maxW) {
    if (!typeset || lines.length < 2) return lines;
    const widths = lines.map((t) => measureLine(t, st, size));
    // THE TRIGGER IS THE WIDENED QUESTION and the filter below is not. A
    // short interior line of several words is reason enough to look for a
    // better arrangement; it is never reason to throw away one that cures a
    // widow. See `headFault()`.
    if (!headFault(lines, widths)) return lines;          // already fine

    const cands = breakCandidates(text, lines.length, st, size, maxW);
    if (!cands || !cands.length) return lines;            // hit the cap, or none

    const clean = cands.filter((c) => !lineFault(c.lines, c.widths));
    if (!clean.length) return lines;                      // no cure; leave it

    // Never trade a widow for dramatic unevenness.
    const evenness = (c) => Math.min(...c.widths) / Math.max(...c.widths);
    let pool = clean.filter((c) => evenness(c) >= TYPESET.evenFloor);
    if (!pool.length) pool = clean;

    // THE RANKING, worst fault first. Short interior lines of any word count
    // lead, because that is what reads as broken; then sentences left split
    // across a break; then sentence ends GAINED, which is the only term that
    // is maximised and so is carried negated; then the function-word ending
    // this pass has always ranked on; and the rag last, which is where the
    // alignment is read.
    const left = alignLeft();
    let best = null, bestKey = null;
    for (const c of pool) {
      const phrase = c.lines.slice(0, -1).filter((l) => endsPhrase(l.trim().split(/\s+/).pop())).length;
      const key = [
        isolatedCount(c.lines, c.widths) + shortMid(c.lines, c.widths),
        splitSentences(c.lines),
        -sentenceEnds(c.lines),
        phrase,
        raggedness(c.widths, left),
      ];
      let better = !bestKey;
      for (let i = 0; !better && i < key.length; i++) {
        if (key[i] !== bestKey[i]) { better = key[i] < bestKey[i]; break; }
      }
      if (better) { best = c; bestKey = key; }
    }
    return best ? best.lines : lines;
  }

  // ONE BLOCK'S LINES, for every block in this engine that may hold the
  // writer's own breaks: each piece between them is wrapped and polished on
  // its own, so a hard break is never moved and the copy either side of it
  // is still set properly. Three layouts asked for this separately and two
  // of them had written the same six lines out; this is that function, once.
  //
  // WITH NO BREAK IN THE TEXT `hardSplit()` returns a single piece and the
  // result is the expression it replaced, down to the order of the calls --
  // which is what leaves every card made before this one exactly where it
  // was, the recorded hashes included.
  function setLines(text, st, size, flags, box, polish) {
    const out = [];
    for (const sg of hardSplit(text, flags)) {
      if (!sg.text.trim()) { out.push(''); continue; }
      const greedy = wrap(sg.text, st, size, box, sg.flags);
      out.push(...(polish === false ? greedy
                                    : polishLines(sg.text, greedy, st, size, box)));
    }
    return out;
  }

  // The lockup's drawn box. layout() positions the logo from it and the
  // bubble guard holds bubbles off it, so the arithmetic lives in one place
  // and the two cannot drift.
  function logoRect() {
    const mark = logoImgOf();
    const h = Math.round(LOGO_WIDTH * (mark.height || 98) / (mark.width || 720));
    const y0 = H - LOGO_BOTTOM_MARGIN - h;
    return { x0: CENTRE_X - LOGO_WIDTH / 2, x1: CENTRE_X + LOGO_WIDTH / 2,
             y0, y1: y0 + h, h };
  }

  // THE FACE'S OWN INK BAND, which is what a meme caption's white strip is
  // sized from. `Hg` measures the cap and the descender; real copy inks
  // higher than the cap, because the dot on an `i` and the ascenders of
  // `dfklbt` rise above it. Built from `Hg` every strip would sit with
  // nothing above the type and all of its slack below -- which is exactly
  // what the Food card found, and why that card measures the same probe.
  // Memoised per face and size: the strips are re-measured on every
  // keystroke otherwise.
  const BAND_PROBE = 'Hdfklbtgjpqy';
  const bandCache = new Map();
  function faceBand(st, size) {
    const key = `${st.family}|${st.weight}|${st.italic ? 'i' : 'r'}|${size}`;
    let b = bandCache.get(key);
    if (!b) {
      setStyle(st, size);
      const m = ctx.measureText(BAND_PROBE);
      b = { asc: m.actualBoundingBoxAscent || size * 0.744,
            desc: m.actualBoundingBoxDescent || size * 0.211 };
      bandCache.set(key, b);
    }
    return b;
  }

  // Font metrics for the overlay's half-leading maths.
  function metrics(st, size) {
    setStyle(st, size);
    const m = ctx.measureText('Hg');
    return {
      ascent: m.actualBoundingBoxAscent || size * 0.75,
      descent: m.actualBoundingBoxDescent || size * 0.21,
      fontAscent: m.fontBoundingBoxAscent || size * 0.8,
      fontDescent: m.fontBoundingBoxDescent || size * 0.2,
    };
  }

  // Where a line's BASELINE goes so that the line's OWN ink is centred in a
  // box of height `h`. The Food card's finding, ported for the Commercial
  // Break eyebrow: the band a line inks varies by a third of its size between
  // all caps and a line with descenders, so one baseline cannot sit them all
  // evenly and the ink is what the eye measures. Falls back to the face's own
  // band when the line has no ink of its own to measure.
  function centreInk(text, st, size, h) {
    setStyle(st, size);
    const m = ctx.measureText(text || 'Hg');
    const asc = m.actualBoundingBoxAscent || size * 0.75;
    const desc = m.actualBoundingBoxDescent || 0;
    return (h - (asc + desc)) / 2 + asc;
  }

  /* ---------- bubble guard rails ---------- */

  // Per-line ink rects for the three text blocks, from the same measurement
  // path that drew them. Horizontal extents are the line's own measured
  // width, so a short line really does leave room beside it. Vertical
  // extents come from the STYLE's ascent and descent rather than the line's
  // own ink, so the boundary does not jump 20px when a line happens to be
  // all lowercase -- what a bubble is held off has to stay still while the
  // copy is being typed.
  function textBoxes(l) {
    if (!l) return [];
    // setStyle writes letterSpacing/wordSpacing on the context, and render()
    // clears both before this runs. Save and restore them the way baseSpace()
    // does, or the next thing drawn inherits a measuring state.
    const hasLS = 'letterSpacing' in ctx, hasWS = 'wordSpacing' in ctx;
    const ls = hasLS ? ctx.letterSpacing : null;
    const ws = hasWS ? ctx.wordSpacing : null;
    const left = alignLeft();
    const out = [];
    const block = (b) => {
      const { lines, baselines, st, size } = b;
      const flagsFor = (i) => (b.flags ? b.flags[i] : null);
      if (!baselines || !baselines.length) return;
      const m = metrics(st, size);
      // A layout reserves a baseline for an empty headline or quote, and for
      // a shown but empty eyebrow, dek, source or caption, so baselines can
      // outnumber lines.
      for (let i = 0; i < baselines.length; i++) {
        const text = (lines && lines[i]) || '';
        if (!text.trim()) continue;
        const w = measureFlagged(text, flagsFor(i), st, size);
        const x0 = (left ? boxLeft(st) : CENTRE_X - w / 2)
                 + hangShift(text, st, size, left, flagsFor(i));
        // `inkHex` is the colour the canvas ACTUALLY fills this block with,
        // which the layouts have carried since the Commercial Break card
        // arrived. The contrast note reads it; nothing else does, and a
        // layout that sets none falls back to the card's own colour.
        out.push({ block: b.name, ink: b.ink, inkHex: b.inkHex, x0, x1: x0 + w,
                   y0: baselines[i] - m.ascent, y1: baselines[i] + m.descent });
      }
    };
    // Whatever this card's layout actually draws, in the order it draws it.
    // Naming the three headline blocks here is what would have had to be
    // rewritten for every new card style.
    for (const b of l.blocks) if (b.visible) block(b);
    if (hasLS) ctx.letterSpacing = ls;
    if (hasWS) ctx.wordSpacing = ws;
    return out;
  }

  // True minimum distance from the circle to the rect, so inflating the rect
  // by pad gives a rounded keep-out -- "the ring stays pad away from the
  // ink", not "the bubble's bounding box stays away from it".
  function circleClearsRect(cx, cy, r, rect, pad) {
    const dx = Math.max(rect.x0 - pad - cx, 0, cx - (rect.x1 + pad));
    const dy = Math.max(rect.y0 - pad - cy, 0, cy - (rect.y1 + pad));
    return dx * dx + dy * dy >= r * r;
  }

  function clampToSafe(cx, cy) {
    return { cx: clamp(cx, BUBBLE_EDGE + BUBBLE_R, W - BUBBLE_EDGE - BUBBLE_R),
             cy: clamp(cy, BUBBLE_EDGE + BUBBLE_R, H - BUBBLE_EDGE - BUBBLE_R) };
  }

  // The keep-out set for a drag: computed once at pointerdown, because text
  // cannot reflow mid-drag and a boundary that jitters is unusable.
  function keepOut(l) {
    return { logo: logoDrawRect(), text: textBoxes(l || lastLayout) };
  }

  // Is this centre legal for bubble i? Edges are clamped separately; this is
  // the lockup, the type and the other bubble.
  function bubbleLegal(i, cx, cy, ko) {
    if (!circleClearsRect(cx, cy, BUBBLE_R, ko.logo, BUBBLE_CLEAR)) return false;
    for (const r of ko.text) {
      if (!circleClearsRect(cx, cy, BUBBLE_R, r, BUBBLE_CLEAR)) return false;
    }
    // And either inset picture, with the same test from the other side.
    // Each yields to the other only when it is itself illegal, so one move
    // settles the pair and neither can chase the other round the card.
    for (const el of liveInsets()) {
      const f = frameOf(el);
      if (f && !circleClearsRect(cx, cy, BUBBLE_R, f, BUBBLE_CLEAR)) return false;
    }
    const other = bubbles[i === 0 ? 1 : 0];
    if (other && Math.hypot(cx - other.cx, cy - other.cy) < BUBBLE_D + BUBBLE_GAP) return false;
    return true;
  }

  // The smallest translation that takes the circle out of one inflated rect.
  // Four candidates -- off each face -- and the nearest wins, which is what
  // makes a dragged bubble hug the boundary it is pressed against instead of
  // jumping to a corner.
  function escapeRect(cx, cy, rect, pad) {
    const out = [
      { cx: rect.x0 - pad - BUBBLE_R, cy },
      { cx: rect.x1 + pad + BUBBLE_R, cy },
      { cx, cy: rect.y0 - pad - BUBBLE_R },
      { cx, cy: rect.y1 + pad + BUBBLE_R },
    ];
    out.sort((a, b) => Math.hypot(a.cx - cx, a.cy - cy) - Math.hypot(b.cx - cx, b.cy - cy));
    return out;
  }

  function firstBlocker(i, cx, cy, ko) {
    if (!circleClearsRect(cx, cy, BUBBLE_R, ko.logo, BUBBLE_CLEAR)) return ko.logo;
    for (const r of ko.text) {
      if (!circleClearsRect(cx, cy, BUBBLE_R, r, BUBBLE_CLEAR)) return r;
    }
    for (const el of liveInsets()) {
      const f = frameOf(el);
      if (f && !circleClearsRect(cx, cy, BUBBLE_R, f, BUBBLE_CLEAR)) return f;
    }
    return null;
  }

  // Move bubble i as close to (cx, cy) as the guards allow: push the circle
  // straight back out of whatever it is touching, by the shortest distance,
  // and repeat for anything that pushes it into something else. Falls back to
  // one axis at a time, then to not moving at all.
  function placeBubble(i, cx, cy, ko) {
    const b = bubbles[i];
    if (!b) return false;
    const keep = ko || keepOut();
    const commit = (p) => {
      const moved = p.cx !== b.cx || p.cy !== b.cy;
      b.cx = p.cx; b.cy = p.cy;
      return moved;
    };

    let p = clampToSafe(cx, cy);
    for (let iter = 0; iter < 6 && !bubbleLegal(i, p.cx, p.cy, keep); iter++) {
      const other = bubbles[i === 0 ? 1 : 0];
      const blocker = firstBlocker(i, p.cx, p.cy, keep);
      if (blocker) {
        let next = null;
        for (const cand of escapeRect(p.cx, p.cy, blocker, BUBBLE_CLEAR)) {
          const c = clampToSafe(cand.cx, cand.cy);
          // The clamp can undo the escape at the card's edge; only take a
          // candidate the clamp actually leaves clear of this blocker.
          if (circleClearsRect(c.cx, c.cy, BUBBLE_R, blocker, BUBBLE_CLEAR)) { next = c; break; }
        }
        if (!next) break;
        p = next;
      } else if (other) {
        // Pushed apart along the line between the two centres.
        const dx = p.cx - other.cx, dy = p.cy - other.cy;
        const d = Math.hypot(dx, dy) || 1;
        const need = BUBBLE_D + BUBBLE_GAP;
        p = clampToSafe(other.cx + dx / d * need, other.cy + dy / d * need);
      } else break;
    }
    if (bubbleLegal(i, p.cx, p.cy, keep)) return commit(p);

    // Cornered: try holding one axis, so a drag along a boundary still runs.
    for (const q of [clampToSafe(cx, b.cy), clampToSafe(b.cx, cy)]) {
      if (bubbleLegal(i, q.cx, q.cy, keep)) return commit(q);
    }
    return false;   // keep the last valid position
  }

  // The legal centre nearest to (cx, cy), searched outward in rings. Used for
  // the first placement and to rescue a bubble the text has grown into.
  function nearestClear(i, cx, cy, ko) {
    const keep = ko || keepOut();
    const start = clampToSafe(cx, cy);
    if (bubbleLegal(i, start.cx, start.cy, keep)) return start;
    for (let rad = 8; rad <= 1300; rad += 8) {
      // Up first, then down, then sideways: vertical room is what a card
      // with a bottom-anchored text block actually has.
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0],
                              [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
        const p = clampToSafe(cx + dx * rad, cy + dy * rad);
        if (bubbleLegal(i, p.cx, p.cy, keep)) return p;
      }
    }
    return null;
  }

  // Where a newly added bubble lands. Hug the safe margin horizontally the
  // way the reference does -- its two bubbles sit at the left and right
  // extremes -- then take the lowest clear centre, because the reference's
  // composition is low on the card. With the copy hidden this lands on the
  // reference position itself; with a full headline it lands above the type.
  function defaultCentre(i, ko) {
    const keep = ko || keepOut();
    const near = BUBBLE_EDGE + BUBBLE_R;
    const far = W - BUBBLE_EDGE - BUBBLE_R;
    const xs = i === 0 ? [near, far, CENTRE_X] : [far, near, CENTRE_X];
    for (const cx of xs) {
      for (let cy = H - BUBBLE_EDGE - BUBBLE_R; cy >= near; cy -= 4) {
        if (bubbleLegal(i, cx, cy, keep)) return { cx, cy };
      }
    }
    return nearestClear(i, xs[0], near, keep) || { cx: xs[0], cy: near };
  }

  /* ---------- layout ---------- */

  // Builds the bottom-anchored stack and reports where its top edge lands.
  function layout(size, polish) {
    // Raw, so the canvas draws the characters the editable holds. Uppercasing
    // is length-preserving for Latin, and the eyebrow's overlay carries the
    // matching text-transform, so its offsets stay one-to-one too.
    // Uppercasing is length-preserving for Latin, so the eyebrow's flags
    // still line up with its characters.
    const eye = blockRich(EDIT.eyebrow);
    const eyebrowText = shown.eyebrow ? eye.text.toUpperCase() : '';
    const head = blockRich(EDIT.headline);
    const headlineText = head.text;
    const dek = blockRich(EDIT.dek);
    const dekText = shown.dek ? dek.text : '';
    const eyeFlags = shown.eyebrow ? emFlags(eye.flags) : null;
    const headFlags = emFlags(head.flags);
    const dekFlags = shown.dek ? emFlags(dek.flags) : null;

    const hs = headStyle();
    // The sweep wraps greedily; only the winning size is polished, so the
    // engine runs once per render rather than at all 26 candidate sizes.
    //
    // THE WRITER'S OWN BREAKS ARE SPLIT OFF FIRST, which `setLines()` does
    // for every block in this engine that takes them. With none in the text
    // it is the greedy-then-polish it always was.
    const L = (txt, st, sz, flags) => setLines(txt, st, sz, flags, BOX_W, polish);
    const headLines = L(headlineText, hs, size, headFlags);
    const dekLines = dekText.trim() ? L(dekText, DEK, DEK.size, dekFlags) : [];
    const eyeLines = eyebrowText.trim() ? L(eyebrowText, EYEBROW, EYEBROW.size, eyeFlags) : [];

    const { h: logoH, y0: logoTop } = logoRect();

    // Walk upward from the logo -- or, where the artwork has moved to the
    // head and that reserved box is empty, up from the card's own floor.
    // The descent passed is the LOWEST VISIBLE block's, because that is the
    // ink that has to land on it: the dek when it is live, the headline
    // when it is not. Both branches read the same anchor, as they always
    // did, so the two cannot drift.
    let dekBaselines = [];
    let cursor;
    if (dekLines.length || (shown.dek && !dekText.trim())) {
      const n = dekLines.length
        || placeholderLines(EDIT.dek, DEK, DEK.size).length;
      const lastDekBaseline = footBaseline(GAP_DEK_LOGO, DEK, DEK.size);
      for (let i = n - 1; i >= 0; i--) {
        dekBaselines[i] = lastDekBaseline - (n - 1 - i) * DEK.size * DEK.leading;
      }
      cursor = dekBaselines[0] - hs.gapDek;
    } else {
      cursor = footBaseline(GAP_DEK_LOGO, hs, size);
    }

    // An empty headline still reserves its placeholder, so there is always
    // somewhere to click to start typing.
    const headBaselines = [];
    const headCount = headLines.length
      || placeholderLines(EDIT.headline, hs, size).length;
    for (let i = headCount - 1; i >= 0; i--) {
      headBaselines[i] = cursor - (headCount - 1 - i) * size * hs.leading;
    }

    const eyeBaselines = [];
    if (eyeLines.length || (shown.eyebrow && !eyebrowText.trim())) {
      const n = eyeLines.length
        || placeholderLines(EDIT.eyebrow, EYEBROW, EYEBROW.size).length;
      const lastEye = (headBaselines[0] ?? cursor) - hs.gapEye;
      for (let i = n - 1; i >= 0; i--) {
        eyeBaselines[i] = lastEye - (n - 1 - i) * EYEBROW.size * EYEBROW.leading;
      }
    }

    // Top edge = ink top of the topmost line (ascender, not baseline).
    const topBaseline = eyeBaselines.length ? eyeBaselines[0] : headBaselines[0];
    const topIsEyebrow = eyeBaselines.length > 0;
    const topSize = topIsEyebrow ? EYEBROW.size : size;
    setStyle(topIsEyebrow ? EYEBROW : hs, topSize);
    const probe = ctx.measureText(eyeBaselines.length ? (eyeLines[0] || 'H') : (headLines[0] || 'H'));
    const ascent = probe.actualBoundingBoxAscent || topSize * 0.75;
    const rawTop = (topBaseline ?? H) - ascent;

    // Bottom ink of the group, for its height. The last line is the dek's if
    // there is one, otherwise the headline's.
    const lastIsDek = dekBaselines.length > 0;
    const lastBaseline = lastIsDek ? dekBaselines[dekBaselines.length - 1]
                                   : headBaselines[headBaselines.length - 1];
    const lastSt = lastIsDek ? DEK : hs;
    const lastSize = lastIsDek ? DEK.size : size;
    setStyle(lastSt, lastSize);
    const lastProbe = ctx.measureText(
      (lastIsDek ? dekLines[dekLines.length - 1] : headLines[headLines.length - 1]) || 'Hg');
    const descent = lastProbe.actualBoundingBoxDescent || lastSize * 0.21;
    const bottomInk = (lastBaseline ?? H) + descent;

    // The whole group moves as one; every internal gap is already baked into
    // the baselines above and is untouched by the shift. The text area runs
    // from the top safe margin down to wherever the group's ink bottoms out
    // in the original composition -- i.e. the logo's existing clearance --
    // so centring can never push text into the logo.
    //   top:    ink top lands on the safe margin
    //   centre: half of that, since both share the same bottom edge
    let shiftY = 0;
    if (align.v === 'top') shiftY = SAFE_TOP - rawTop;
    else if (align.v === 'center') shiftY = (SAFE_TOP - rawTop) / 2;

    if (shiftY) {
      for (let i = 0; i < eyeBaselines.length; i++) eyeBaselines[i] += shiftY;
      for (let i = 0; i < headBaselines.length; i++) headBaselines[i] += shiftY;
      for (let i = 0; i < dekBaselines.length; i++) dekBaselines[i] += shiftY;
    }

    // The same three blocks the card has always drawn, in the same order,
    // named once so that render(), the overlay, the bubble keep-out and the
    // contrast note can all stop naming them individually. The arrays are the
    // ones above, not copies, so the shift that moved the baselines has
    // already moved these.
    const blocks = [
      // `want` is the string the overlay should hold: the canvas's own lines
      // plus back the trailing break the layout just dropped. Without it a
      // block ending on the writer's break is a character shorter than the
      // overlay and `syncEditableBreaks()` refuses every rewrap from then
      // on, which drifts the caret off the glyphs -- the Commercial Break
      // card's recorded finding, and the reason these three carry it too.
      { name: 'eyebrow', el: EDIT.eyebrow, lines: eyeLines, baselines: eyeBaselines,
        st: EYEBROW, size: EYEBROW.size, ink: 'eyebrow', visible: shown.eyebrow,
        flags: sliceFlags(eyebrowText, eyeFlags, eyeLines),
        want: wantText(eyebrowText, eyeLines) },
      { name: 'headline', el: EDIT.headline, lines: headLines, baselines: headBaselines,
        st: hs, size, ink: 'body', visible: true,
        flags: sliceFlags(headlineText, headFlags, headLines),
        want: wantText(headlineText, headLines) },
      { name: 'dek', el: EDIT.dek, lines: dekLines, baselines: dekBaselines,
        st: DEK, size: DEK.size, ink: 'body', visible: shown.dek,
        flags: sliceFlags(dekText, dekFlags, dekLines),
        want: wantText(dekText, dekLines) },
    ];

    return { size, blocks, headLines, dekLines, eyeLines, headBaselines, dekBaselines, eyeBaselines,
             logoTop, logoH,
             // The stack can now run PAST the reserved box, so the draw's own
             // floor has to move with it or the dek is silently dropped.
             textFloor: footDrawFloor(),
             top: rawTop + shiftY,
             // Pre-shift, so the fit test is about the group's HEIGHT rather
             // than where it was moved to.
             rawTop, bottomInk: bottomInk + shiftY, groupH: bottomInk - rawTop, shiftY };
  }

  /* ---------- the text card's layout ---------- */

  // Top-anchored, which is what the reference is: the headline's ink top sits
  // at 230 on all three of its text cards, the short one included, and that
  // one leaves its white space at the bottom rather than floating in the
  // middle. The body flows down from a fixed gap below the headline, with
  // paragraphs spaced by PARA_EXTRA, and the lockup never moves.
  function layoutText(headSize, bodySize, polish, withImage) {
    const hs = textHeadStyle();
    const headRich = blockRich(EDIT.textHead);
    const headText = shown.textHead ? headRich.text : '';
    const headFlags = shown.textHead ? emFlags(headRich.flags) : null;
    const paras = shown.body ? blockParas(EDIT.body) : [];

    // The editorial break pass runs on the HEADLINE only. The body is the one
    // block the overlay wraps for itself, so its breaks have to be the greedy
    // ones CSS will make; polishing them would put the caret on lines the
    // browser never drew.
    const headLines = polish
      ? polishLines(headText, wrap(headText, hs, headSize, BOX_W, headFlags), hs, headSize)
      : wrap(headText, hs, headSize, BOX_W, headFlags);

    // The list, if there is one. The marker column is taken off the LEFT of
    // the ordinary box, so everything below -- the wrap, the draw, the
    // overlay, the bubble keep-out -- follows from this one style object
    // rather than from an indent passed down through each of them.
    const marks = listOn() ? listMarks(paras) : null;
    const indent = marks ? listIndent(bodySize, marks) : 0;
    const bs = bodyStyle(indent);
    const bsW = boxW(bs);

    let bodyLines = [];
    let bodyFlags = [];
    let bodyStarts = [];      // true where a line opens a paragraph
    let bodyGaps = [];        // true where PARA_EXTRA goes above the line
    // Each paragraph is split on its hard breaks and each piece is wrapped on
    // its own, because a \n is a line the writer asked for and wrap() would
    // treat it as an ordinary break opportunity and drop it. The gap belongs
    // to a paragraph, never to a hard break -- and never to an empty
    // paragraph, which is one blank line and nothing more.
    const paraFirst = [];     // the line each paragraph opens on
    paras.forEach((para) => {
      paraFirst.push(bodyLines.length);
      const segs = para.text.split('\n');
      // CSS swallows a break at the very end of a block -- measured, "a\n"
      // is one line box and "a\n\n" is two -- so the canvas drops the same
      // one, or every soft break at a paragraph's end would cost the card a
      // line the browser never drew.
      if (segs.length > 1 && segs[segs.length - 1] === '') segs.pop();
      const blank = !para.text.trim();
      let at = 0;
      segs.forEach((seg, si) => {
        const flags = emFlags(para.flags.slice(at, at + seg.length));
        const lines = seg ? wrap(seg, bs, bodySize, bsW, flags) : [];
        if (!lines.length) lines.push('');
        const sliced = sliceFlags(seg, flags, lines);
        lines.forEach((ln, li) => {
          bodyLines.push(ln);
          bodyFlags.push(sliced ? sliced[li] : null);
          bodyStarts.push(si === 0 && li === 0);
          bodyGaps.push(si === 0 && li === 0 && !blank);
        });
        at += seg.length + 1;      // past the break itself
      });
    });

    // Each block is optional and each may be empty, and the two are not the
    // same thing: a block switched off takes no room at all, while an empty
    // one that is still switched on reserves its placeholder, because that
    // is the target the writer clicks. Blank lines, so nothing is drawn.
    const headCount = shown.textHead
      ? (headLines.length || placeholderLines(EDIT.textHead, hs, headSize).length)
      : 0;
    while (headLines.length < headCount) headLines.push('');
    if (!shown.body) { bodyLines = []; bodyFlags = []; bodyStarts = []; bodyGaps = []; }
    if (shown.body && !bodyLines.some((ln) => ln.trim())) {
      const n = placeholderLines(EDIT.body, bs, bodySize).length;
      bodyLines = new Array(n).fill('');
      bodyFlags = new Array(n).fill(null);
      bodyStarts = bodyLines.map((x, i) => i === 0);
      bodyGaps = bodyLines.map(() => false);
    }

    // ---- the supporting image's band ----
    // ONE derived number for the air around a picture: one body line's own
    // pitch. That is the blank line a writer would type to separate a
    // photograph from the copy, and because it comes off the body size it
    // shrinks WITH the type when the fitting sweep steps down -- the spacing
    // recalculated proportionally rather than compressed, which this
    // repository never does.
    //
    // A band is `gap + frame + gap` and it REPLACES the gap at the boundary
    // it is dropped on -- PARA_EXTRA inside the copy, the headline's own gap
    // above it -- so no gap is ever doubled. Two pictures on the SAME
    // boundary stack with one gap between them, in INSET_KINDS order, so
    // the result is never ambiguous: the photograph above the screenshot.
    const nParas = Math.max(1, paraFirst.length);
    const imgGap = bodySize * BODY.leading;
    const bm = metrics(bs, bodySize);
    const bands = (withImage || []).map((el) => ({
      kind: el.kind, w: el.w, h: el.h,
      slot: clamp(Math.round(imageAt(el)), 0, nParas),
    }));
    const bandsAt = (k) => bands.filter((b) => b.slot === k);
    // What a boundary's band costs: a gap above, a gap between each pair,
    // and a gap below.
    const bandH = (k) => {
      const g = bandsAt(k);
      return g.length ? g.reduce((a, b) => a + b.h, 0) + imgGap * (g.length + 1) : 0;
    };
    // Where each picture lands, keyed by kind. An OUTPUT: in flow nothing
    // stores it, which is what keeps the geometry from being circular.
    const bandRects = {};
    // Lay a boundary's pictures downward from the ink above it and return
    // where the ink below begins.
    // Which line each boundary's band sits above, for the boundaries that
    // are INSIDE the copy. Above the body and below the last paragraph are
    // not lines, and the overlay needs no gap for either.
    const lineSlot = {};
    for (let k = 1; k < nParas; k++) if (bandsAt(k).length) lineSlot[paraFirst[k]] = k;
    const layBand = (k, inkTop) => {
      let y = inkTop;
      for (const b of bandsAt(k)) {
        y += imgGap;
        bandRects[b.kind] = { y, w: b.w, h: b.h, x: insetAnchorX(b.w) };
        y += b.h;
      }
      return y + imgGap;
    };

    const { h: logoH, y0: logoTop } = logoRect();

    // THE HEAD OF THE BAND, which is the card's top margin on every card
    // whose mark is at the foot and TEXT_LOGO_CLEAR below the artwork on one
    // whose mark has moved to the head. Taken ONCE here and read everywhere
    // below, so the whole stack is built against one number.
    const band = textBand();
    const bandTop = band.top;

    // The stack is anchored at the HEAD OF THE BAND, so whichever block
    // comes first starts there: drop the headline and the body begins where
    // the headline would have.
    const headBaselines = [];
    if (headCount) {
      setStyle(hs, headSize);
      const probe = ctx.measureText(headLines[0] || 'H');
      const ascent = probe.actualBoundingBoxAscent || headSize * 0.75;
      for (let i = 0; i < headCount; i++) {
        headBaselines.push(bandTop + ascent + i * headSize * hs.leading);
      }
    }

    const headInk = headBaselines.length
      ? headBaselines[headBaselines.length - 1] + metrics(hs, headSize).descent
      : bandTop;

    const bodyBaselines = [];
    if (bodyLines.length) {
      setStyle(bs, bodySize);
      let y;
      if (headBaselines.length) {
        y = headBaselines[headBaselines.length - 1] + GAP_HEAD_BODY;
      } else {
        const probe = ctx.measureText(bodyLines[0] || 'H');
        y = bandTop + (probe.actualBoundingBoxAscent || bodySize * 0.75);
      }
      if (bandsAt(0).length) {
        // With no headline the first picture starts ON the top margin, so
        // the ink above it is one gap higher than the margin.
        y = layBand(0, headBaselines.length ? headInk : bandTop - imgGap) + bm.ascent;
      }
      bodyLines.forEach((ln, i) => {
        const k = lineSlot[i];
        if (k !== undefined) {
          // `y` is still the previous line's baseline here, so the band's
          // air is measured off the ink above it.
          y = layBand(k, y + bm.descent) + bm.ascent;
        } else if (i) {
          y += bodySize * BODY.leading + (bodyGaps[i] ? PARA_EXTRA : 0);
        }
        bodyBaselines.push(y);
      });
    } else if (bandsAt(0).length) {
      layBand(0, headBaselines.length ? headInk : bandTop - imgGap);
    }
    if (bandsAt(nParas).length) {
      const lastInk = bodyBaselines.length
        ? bodyBaselines[bodyBaselines.length - 1] + bm.descent : headInk;
      layBand(nParas, lastInk);
    }

    // The overlay's own gap, for the ONE case CSS has to carry: a boundary
    // inside the copy. Slot 0 is free, because the overlay's top is derived
    // from the first baseline the canvas just moved; the last slot is free
    // because nothing follows it. The value is exactly the extra
    // baseline-to-baseline advance the canvas took, so the browser's line
    // boxes stay the ones the canvas drew and the caret stays on the glyphs.
    const flowGaps = [];
    for (let k = 1; k < nParas; k++) {
      if (!bandsAt(k).length) continue;
      flowGaps.push({ child: k + 1,
                      px: bm.descent + bandH(k) + bm.ascent - bodySize * BODY.leading });
    }

    const blocks = [
      { name: 'textHead', el: EDIT.textHead, lines: headLines, baselines: headBaselines,
        st: hs, size: headSize, ink: 'body', visible: shown.textHead,
        flags: sliceFlags(headText, headFlags, headLines) },
      { name: 'body', el: EDIT.body, lines: bodyLines, baselines: bodyBaselines,
        st: bs, size: bodySize, ink: 'body', visible: shown.body,
        flags: bodyFlags, starts: bodyStarts, wrapsItself: true, paras: true,
        flowGaps,
        // The overlay's box has to cover the gaps as well as the lines, or
        // the clickable area ends short of the copy. A band inside the copy
        // stands in for one paragraph gap, so it is the DIFFERENCE that is
        // added here, once per band.
        extra: PARA_EXTRA * bodyGaps.filter((g, i) => g && i).length
             + flowGaps.reduce((a, g) => a + g.px - PARA_EXTRA, 0) },
    ];

    // Copy that will not fit is NOT drawn into the lockup's zone. It stays in
    // the editor, where it can be shortened; the card simply stops drawing at
    // the line that would cross the guard, and says how much is held back.
    let hidden = null;
    for (const b of blocks) {
      if (!b.visible || !b.baselines.length) continue;
      setStyle(b.st, b.size);
      const descent = ctx.measureText('Hg').actualBoundingBoxDescent || b.size * 0.21;
      const limit = logoGuard();
      let clip = b.baselines.length;
      for (let i = 0; i < b.baselines.length; i++) {
        if (b.baselines[i] + descent > limit) { clip = i; break; }
      }
      if (clip < b.lines.length) {
        b.clip = clip;
        const lost = b.lines.length - clip;
        if (!hidden) hidden = { block: b.name, lines: lost };
        else hidden.lines += lost;
      }
    }

    // Where each marker goes: its item's OWN first line, at the measured
    // inset into the gutter and centred MARK_RISE above that line's
    // baseline. An item whose first line is clipped away carries none, so
    // the card never leaves a bullet pointing at copy it did not draw.
    const listRows = [];
    if (marks) {
      const body = blocks[1];
      const stop = body.clip == null ? bodyBaselines.length : body.clip;
      marks.forEach((m, i) => {
        const line = paraFirst[i];
        if (!m || line == null || line >= stop || bodyBaselines[line] == null) return;
        listRows.push({ ...m, i, size: bodySize, baseline: bodyBaselines[line],
                        x: BOX_LEFT + MARK_INSET * bodySize,
                        cy: bodyBaselines[line] - MARK_RISE * bodySize });
      });
    }

    setStyle(bs, bodySize);
    const lastProbe = ctx.measureText(bodyLines[bodyLines.length - 1] || 'Hg');
    const descent = lastProbe.actualBoundingBoxDescent || bodySize * 0.21;
    const bottomInk = Math.max((bodyBaselines[bodyBaselines.length - 1]
                       ?? headBaselines[headBaselines.length - 1]
                       ?? bandTop) + descent,
                       ...Object.values(bandRects).map((r) => r.y + r.h));

    // The composition is BUILT at the head and then moved down as one, which
    // is layoutQuote()'s own shape with the sign reversed: every internal gap
    // is already baked into the baselines above and the move does not touch
    // one of them. The slack is what the copy leaves between its own ink
    // bottom and the lockup's protected zone, and it is CLAMPED AT ZERO --
    // so a card whose copy overflows shifts by nothing and its clip, its
    // warning and its hard refusal behave exactly as they always did.
    //
    // THE FIT TESTS ARE ALL ABOVE THIS LINE, on the unshifted geometry:
    // `clip`, `hidden` and `over` are what textSweep() judges a candidate
    // on, so the sweep cannot move and neither can any size this card has
    // ever chosen. `over` reads the pre-shift `bottomInk` for the same
    // reason, and the two agree anyway, because a card that is over has no
    // slack to spend.
    const over = bottomInk > logoGuard();
    const shiftY = over ? 0 : Math.max(0, logoGuard() - bottomInk) * textShiftK();
    if (shiftY) {
      // The four collections every other reader derives from. placeEditable()
      // takes the overlay's top from baselines[0], textBoxes() feeds the
      // proofreader and judgeInk(), frameOf() reads the bands and
      // drawListMarks() reads the rows -- so moving these four moves the
      // whole card, the caret included, with nothing else to keep in step.
      for (let i = 0; i < headBaselines.length; i++) headBaselines[i] += shiftY;
      for (let i = 0; i < bodyBaselines.length; i++) bodyBaselines[i] += shiftY;
      for (const r of Object.values(bandRects)) r.y += shiftY;
      for (const row of listRows) { row.baseline += shiftY; row.cy += shiftY; }
    }

    return { size: headSize, bodySize, blocks, headLines, bodyLines, bodyFlags, bodyStarts,
             bodyGaps, headBaselines, bodyBaselines, logoTop, logoH, hidden,
             listRows, listIndent: indent, paraFirst,
             top: bandTop + shiftY,
             // Pre-shift, so anything asking where the stack STARTS from
             // reads the anchor rather than where Place has moved it to --
             // the quote card's own distinction.
             rawTop: bandTop, bottomInk: bottomInk + shiftY, bands: bandRects,
             // The line drawLines() will not paint past. With the mark at the
             // foot this IS the expression it already defaulted to; with the
             // mark at the head there is no lockup below the copy to protect.
             textFloor: band.drawFloor,
             groupH: bottomInk - bandTop, shiftY, over };
  }

  // The copy WINS. A card that holds a photograph is swept with the band in
  // the stack; if no pass fits, the copy is laid out exactly as it would be
  // with no photograph at all and the picture is HELD -- never clipped,
  // never drawn over the lockup, and the type never shrunk past its approved
  // minimum to make room for one. That costs two extra layouts in the case
  // where it will not fit, because the sweep tests the floor first.
  function chooseTextLayout() {
    const live = liveInsets();
    if (!live.length) return textSweep([]);
    const both = textSweep(live);
    if (!both.overflow) return both;
    // One picture may still fit where two did not, and the one to try is
    // the SMALLER band -- it is the likelier of the two and it costs one
    // sweep rather than two. Past that the copy is laid out as though
    // neither existed and both are held: the copy wins, always.
    if (live.length > 1) {
      const small = live.slice().sort((a, b) => a.h - b.h)[0];
      const one = textSweep([small]);
      if (!one.overflow) {
        return { ...one, held: live.filter((el) => el !== small).map((el) => el.kind) };
      }
    }
    return { ...textSweep([]), held: live.map((el) => el.kind) };
  }

  // Both at the panel's sizes while the copy fits. Then the BODY steps down,
  // because the brief asks for the headline to stay dominant; then the
  // headline, to the floor the serif style already has; and then the card
  // says the copy is too long rather than shrinking the type away.
  function textSweep(withImage) {
    const hs = textHeadStyle();
    // A LAYOUT THAT DROPS A LINE HAS NOT FITTED, whether or not a picture is
    // in the flow. The two questions are not the same: `hidden` measures
    // every line against 'Hg', which has a descender, where `over` measures
    // the last line's own ink, which often has none -- so a line can be
    // clipped while the ink still clears the guard, and that is the gap this
    // test used to leave open.
    //
    // IT WAS GATED ON A PICTURE and should not have been. Measured on the
    // Jenna & Sheinelle text card, whose face sets the shared template copy
    // one line longer than Source Sans 3 does: the body clipped a line at
    // 65px -- the TOP of its own ladder -- and the sweep stopped there,
    // because `over` was false. The card then warned about copy it could
    // have set simply by taking the step down it already had.
    // It also left the card's own HARD FLOOR half-applied: typing past the
    // floor is refused on an INK overflow and was quietly accepted on a
    // line-box one, so the writer got clipped copy instead of a refusal.
    // Both halves are the same one-line fix.
    const fits = (x) => !x.over && !x.hidden;
    let l = layoutText(hs.fixed, BODY.size, typeset, withImage);
    if (fits(l)) return { ...l, overflow: false };
    // Copy that will not fit even at the floor is answered in two layouts
    // rather than thirty. That is the case where someone is mid-sentence in a
    // long piece, so it is exactly the one that must not cost a keystroke:
    // measured, the full walk was 15.3ms a render against a ~37ms budget.
    const floor = layoutText(hs.min, BODY.min, typeset, withImage);
    if (!fits(floor)) return { ...floor, overflow: true };
    for (let b = BODY.size - 1; b >= BODY.min; b--) {
      l = layoutText(hs.fixed, b, typeset, withImage);
      if (fits(l)) return { ...l, overflow: false };
    }
    for (let h = hs.fixed - 1; h >= hs.min; h--) {
      l = layoutText(h, BODY.min, typeset, withImage);
      if (fits(l)) return { ...l, overflow: false };
    }
    return { ...l, overflow: true };
  }

  /* ---------- the quote card's layout ---------- */

  // The same walk as the headline's, with the quote card's three blocks and
  // its own measured gaps. Each block that is switched off hands its position
  // to the one above it, so hiding the caption moves the source down to the
  // caption's clearance rather than leaving a hole.
  //
  // The stack is always BUILT bottom-anchored, against the lockup, and then
  // moved as one by Place -- the same two steps, and the same two shifts, the
  // headline layout uses. Building it the other way round for Top would put
  // the gaps in a different order and the card would not be the same
  // composition moved; it would be a different one.
  function layoutQuote(size, polish) {
    const quoteRich = blockRich(EDIT.quote);
    const quoteText = shown.quote ? quoteRich.text : '';
    // Uppercased on the way to the canvas, like the eyebrow: the transform is
    // length-preserving for Latin and the overlay carries the matching CSS,
    // so the caret offsets stay one-to-one.
    const sourceRich = blockRich(EDIT.source);
    const sourceText = shown.source ? sourceRich.text.toUpperCase() : '';
    const captionRich = blockRich(EDIT.caption);
    const captionText = shown.caption ? captionRich.text : '';
    const quoteFlags = shown.quote ? emFlags(quoteRich.flags) : null;
    const sourceFlags = shown.source ? emFlags(sourceRich.flags) : null;
    const captionFlags = shown.caption ? emFlags(captionRich.flags) : null;

    const P = (txt, lines, st, sz) => (polish ? polishLines(txt, lines, st, sz) : lines);
    const quoteLines = P(quoteText, wrap(quoteText, QUOTE, size, QUOTE_BOX_W, quoteFlags), QUOTE, size);
    const sourceLines = sourceText.trim()
      ? P(sourceText, wrap(sourceText, SOURCE, SOURCE.size, QUOTE_BOX_W, sourceFlags), SOURCE, SOURCE.size) : [];
    const captionLines = captionText.trim()
      ? P(captionText, wrap(captionText, CAPTION, CAPTION.size, QUOTE_BOX_W, captionFlags), CAPTION, CAPTION.size) : [];

    const { h: logoH, y0: logoTop } = logoRect();

    // Walk upward from the lockup -- or, where the artwork has moved to the
    // head and that reserved box is empty, up from the card's own floor.
    // `cursor` is where the next block's LAST baseline goes, and the first
    // VISIBLE block is the one that consumes it, so the descent handed over
    // is that block's. The test is `stack()`'s own, written once here so the
    // two cannot answer "is this block live" differently.
    const shows = (lines, show) => lines.length || show;
    const lowest = shows(captionLines, shown.caption) ? { st: CAPTION, size: CAPTION.size }
      : shows(sourceLines, shown.source) ? { st: SOURCE, size: SOURCE.size }
      : { st: QUOTE, size };
    let cursor = footBaseline(GAP_QUOTE_LOGO, lowest.st, lowest.size);

    const stack = (lines, show, st, el, gapAbove) => {
      const baselines = [];
      if (!lines.length && !show) return baselines;
      const n = lines.length || placeholderLines(el, st, st.size).length;
      for (let i = n - 1; i >= 0; i--) baselines[i] = cursor - (n - 1 - i) * st.size * st.leading;
      cursor = baselines[0] - gapAbove;
      return baselines;
    };

    const captionBaselines = stack(captionLines, shown.caption, CAPTION, EDIT.caption, GAP_SOURCE_CAPTION);
    const sourceBaselines = stack(sourceLines, shown.source, SOURCE, EDIT.source, GAP_QUOTE_SOURCE);

    // An empty quote still reserves its placeholder, so there is always
    // somewhere to click to start typing -- the same rule the headline
    // follows.
    const quoteBaselines = [];
    if (shown.quote) {
      const n = quoteLines.length || placeholderLines(EDIT.quote, QUOTE, size).length;
      for (let i = n - 1; i >= 0; i--) quoteBaselines[i] = cursor - (n - 1 - i) * size * QUOTE.leading;
    }

    const blocks = [
      { name: 'quote', el: EDIT.quote, lines: quoteLines, baselines: quoteBaselines,
        st: QUOTE, size, ink: 'body', visible: shown.quote,
        flags: sliceFlags(quoteText, quoteFlags, quoteLines) },
      { name: 'source', el: EDIT.source, lines: sourceLines, baselines: sourceBaselines,
        st: SOURCE, size: SOURCE.size, ink: 'body', visible: shown.source,
        flags: sliceFlags(sourceText, sourceFlags, sourceLines) },
      { name: 'caption', el: EDIT.caption, lines: captionLines, baselines: captionBaselines,
        st: CAPTION, size: CAPTION.size, ink: 'body', visible: shown.caption,
        flags: sliceFlags(captionText, captionFlags, captionLines) },
    ];

    // Ink top of the topmost line that is actually drawn, and ink bottom of
    // the lowest, measured the same way the headline layout measures them.
    const live = blocks.filter((b) => b.visible && b.baselines.length);
    const first = live[0];
    const last = live[live.length - 1];
    let rawTop = H, bottomInk = H;
    if (first) {
      setStyle(first.st, first.size);
      const probe = ctx.measureText(first.lines[0] || 'H');
      rawTop = first.baselines[0] - (probe.actualBoundingBoxAscent || first.size * 0.75);
      setStyle(last.st, last.size);
      const lastProbe = ctx.measureText(last.lines[last.lines.length - 1] || 'Hg');
      bottomInk = last.baselines[last.baselines.length - 1]
                + (lastProbe.actualBoundingBoxDescent || last.size * 0.21);
    }

    // Top puts the ink top on the safe margin; Centre is half of that, since
    // both share the same bottom edge. Every gap inside the stack is already
    // in the baselines and is untouched by the move, and the lockup does not
    // move with it -- it is drawn from logoRect(), not from here.
    let shiftY = 0;
    if (align.v === 'top') shiftY = SAFE_TOP - rawTop;
    else if (align.v === 'center') shiftY = (SAFE_TOP - rawTop) / 2;
    if (shiftY) {
      for (const b of blocks) {
        for (let i = 0; i < b.baselines.length; i++) b.baselines[i] += shiftY;
      }
    }

    return { size, blocks, quoteLines, sourceLines, captionLines,
             quoteBaselines, sourceBaselines, captionBaselines,
             logoTop, logoH,
             // The stack can now run PAST the reserved box, so the draw's own
             // floor has to move with it or the caption is silently dropped.
             textFloor: footDrawFloor(),
             top: rawTop + shiftY,
             // Pre-shift, so the fit test is about the stack's HEIGHT rather
             // than where Place has moved it to.
             rawTop, bottomInk: bottomInk + shiftY,
             groupH: bottomInk - rawTop, shiftY };
  }

  // Automatic quote sizing, which is the Quote card's one piece of real
  // behaviour, and deliberately the same rule as the headline's: the largest
  // size from 90 down to 65 that reaches at most three lines and keeps the
  // block inside the area Place leaves it -- the bottom half of the card for
  // the bottom-anchored composition, the whole card above the safe margin for
  // Top and Centre, which is placeLimit()'s own rule. Shrinking fits more
  // words per line, so the size falls as the copy grows, which is the whole
  // feature.
  //
  // The line gate has to be strict to reproduce the design. Without one the
  // sweep stops at 89, where the reference copy runs to six lines that
  // technically still clear the half-way mark; at four it stops at 68, a
  // four-line composition one step too large. At three, copy that cannot
  // reach three lines anywhere in the range -- the reference's own included
  // -- falls through to the floor and is set at 65 in four lines, which IS
  // the reference card. That is exactly how the headline card arrives at its
  // own four-line reference.
  //
  // 65 is the TODAY panel's quote size and a HARD floor: copy that will not
  // fit on the card even there warns rather than being shrunk further, which
  // is the call made when this was specified.
  function chooseQuoteLayout() {
    const limit = placeLimit();
    const settle = (size, greedy) => {
      if (!typeset) return greedy;
      const q = layoutQuote(size, true);
      for (const k of ['quoteLines', 'sourceLines', 'captionLines']) {
        if (q[k].length !== greedy[k].length) return greedy;
      }
      if (greedy.rawTop >= limit && q.rawTop < limit) return greedy;
      return q;
    };
    for (let size = QUOTE.max; size >= QUOTE.min; size--) {
      const g = layoutQuote(size);
      if (g.quoteLines.length <= QUOTE.maxLines && g.rawTop >= limit) {
        return { ...settle(size, g), overflow: false };
      }
    }
    const floorG = layoutQuote(QUOTE.min);
    const floor = settle(QUOTE.min, floorG);
    // Only a quote that will not fit ON THE CARD is a fault worth saying
    // something about. Crossing the half-way line at 65 is just a long quote.
    return { ...floor, overflow: floor.rawTop < SAFE_TOP };
  }

  /* ---------- the meme card's layout ---------- */

  // One block's paragraphs, each split on its hard breaks and each piece
  // wrapped on its own. A \n is a line the WRITER asked for: wrap() would
  // treat it as an ordinary break opportunity and sliceLines() would drop it.
  // That is the body's rule, lifted here because a caption carries the
  // writer's own breaks for exactly the same reason.
  function wrapParas(el, st, size) {
    const lines = [];
    const flags = [];
    blockParas(el).forEach((para) => {
      const segs = para.text.split('\n');
      // CSS swallows a break at the very end of a block -- "a\n" is one line
      // box and "a\n\n" is two -- so the canvas drops the same one.
      if (segs.length > 1 && segs[segs.length - 1] === '') segs.pop();
      let at = 0;
      segs.forEach((seg) => {
        const f = emFlags(para.flags.slice(at, at + seg.length));
        const ls = seg ? wrap(seg, st, size, boxW(st), f) : [];
        if (!ls.length) ls.push('');
        const sliced = sliceFlags(seg, f, ls);
        ls.forEach((ln, li) => { lines.push(ln); flags.push(sliced ? sliced[li] : null); });
        at += seg.length + 1;      // past the break itself
      });
    });
    return { lines, flags };
  }

  // A caption's box: its panel, inset by a twelfth of the panel's width each
  // side, and centred on the PANEL's axis rather than the card's. That last
  // part is the whole reason centreX() exists.
  function memeCapStyle(i) {
    const rect = memeCapRect(i);
    const side = rect.w * MEME_SIDE;
    return { ...MEME_CAP, boxW: rect.w - side * 2, boxLeft: rect.x + side,
             centreX: rect.x + rect.w / 2 };
  }

  // Every strip a caption draws, as rects in canvas pixels. ONE function, so
  // the fill, the lockup's collision test, the caption drag and the suite all
  // read the same geometry instead of four expressions that could drift.
  function memeStripRects(b) {
    const out = [];
    const left = alignLeft();
    const bl = boxLeft(b.st);
    const cx = centreX(b.st);
    b.lines.forEach((line, i) => {
      if (!line) return;                    // a blank line carries no strip
      const flags = b.flags && b.flags[i];
      const adv = measureFlagged(line, flags, b.st, b.size);
      // The hang moves the type, so it moves the strip with it.
      const hang = hangShift(line, b.st, b.size, left, flags);
      const x = (left ? bl : cx - adv / 2) + hang - b.padX;
      out.push({ x, y: b.baselines[i] - b.band.asc - b.padY,
                 w: adv + b.padX * 2, h: b.boxH });
    });
    return out;
  }

  // BOTTOM-CENTRE UNLESS A CAPTION IS ALREADY SITTING THERE, and there is
  // nothing that can override it -- the control that could was removed,
  // because "always on the bottom unless" is only true without one. It is a
  // collision test against the lockup's own rect rather than a test of the
  // PLACEMENT, which is stricter in the one way that matters: a caption set
  // to Bottom in the FIRST panel of three is nowhere near the mark, and the
  // lockup correctly stays where it is.
  function memeLogoSide(boxes) {
    const r = logoRect();
    const box = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
    return boxes.some((b) => !rectsClear(frameAt(b.x, b.y, b.w, b.h), box, MEME_LOGO_CLEAR))
      ? 'topleft' : 'bottom';
  }

  function layoutMeme(centreSize, panelSize) {
    const rects = memeRects();
    const blocks = [];
    for (let i = 0; i <= MEME_CENTRE; i++) {
      const el = memeCapEl(i);
      if (!el || !memeLive(i)) continue;
      const rect = memeCapRect(i);
      const size = i === MEME_CENTRE ? centreSize : panelSize;
      const st = memeCapStyle(i);
      let { lines, flags } = wrapParas(el, st, size);
      // An empty caption still reserves its placeholder, so there is always
      // somewhere to click. The lines are blank, so the canvas draws neither
      // type nor strip -- only the geometry is kept.
      if (!lines.some((t) => t.trim())) {
        const n = placeholderLines(el, st, size).length;
        lines = new Array(n).fill('');
        flags = new Array(n).fill(null);
      }
      const band = faceBand(st, size);
      const padX = MEME_PAD_X * size;
      const padY = MEME_PAD_Y * size;
      const boxH = band.asc + band.desc + padY * 2;
      const pitch = size * MEME_CAP.leading;
      // The strips OVERLAP where boxH exceeds the pitch, which at the spec
      // size they do by 8px; the block's height is therefore the union and
      // not n boxes stacked.
      const totalH = (lines.length - 1) * pitch + boxH;
      // THREE POSITIONS AND NOTHING BETWEEN THEM. A caption used to carry a
      // free offset a drag had written; it does not any more, so it cannot
      // leave its panel by construction rather than by a clamp.
      const c = memeCaps[i];
      const lo = rect.y + MEME_EDGE;
      const hi = rect.y + rect.h - MEME_EDGE - totalH;
      let top;
      if (c.place === 'top') top = lo;
      else if (c.place === 'center') top = rect.y + (rect.h - totalH) / 2;
      else top = hi;
      top = clamp(top, Math.min(lo, hi), Math.max(lo, hi));
      const b = { name: `meme${i}`, el, lines, flags, st, size, ink: 'meme',
                  visible: true, wrapsItself: true, paras: true, paraGap: 0,
                  baselines: lines.map((ln, k) => top + k * pitch + padY + band.asc),
                  cap: i, rect, top, totalH, band, padX, padY, boxH,
                  boxHex: memeBoxOf(c).hex, inkHex: memeBoxInk(memeBoxOf(c).hex),
                  fits: totalH <= rect.h - MEME_EDGE * 2 };
      b.strips = memeStripRects(b);
      blocks.push(b);
    }

    const boxes = [].concat(...blocks.map((b) => b.strips));
    const side = memeLogoSide(boxes);
    const r = logoRect();
    const logoX = side === 'topleft' ? MEME_LOGO_X : r.x0;
    const logoTop = side === 'topleft' ? MEME_LOGO_Y : r.y0;
    const logoBox = frameAt(logoX, logoTop, LOGO_WIDTH, r.h);
    return {
      size: centreSize, panelSize, blocks, rects, logoTop, logoH: r.h, logoX,
      logoSide: side,
      logoHit: boxes.some((b) => !rectsClear(frameAt(b.x, b.y, b.w, b.h), logoBox, 0)),
      // A meme caption is never clipped at the lockup. The clip under every
      // other style exists for copy a layout GREW into the mark; a caption is
      // where the writer put it, so the card warns and draws both -- and the
      // lockup is painted last, so it is never the thing that disappears.
      textFloor: H,
      over: blocks.some((b) => !b.fits),
      top: 0, rawTop: 0, bottomInk: H, groupH: H, shiftY: 0,
    };
  }

  function chooseMemeLayout() {
    // At the spec sizes nothing is swept, which is the ordinary case and one
    // layout per render. Only the group that does not fit is stepped down,
    // and the two groups are independent: the centre caption and the panel
    // captions are two different specs in the reference and one should never
    // drag the other with it. WITHIN the panels it is one size for all of
    // them, so a three-panel meme whose middle caption runs long still reads
    // as a set.
    const first = layoutMeme(MEME_CENTRE_SPEC.size, MEME_PANEL_SPEC.size);
    if (!first.over) return { ...first, overflow: false };
    const bad = (l, centre) => l.blocks.some((b) => (b.cap === MEME_CENTRE) === centre && !b.fits);
    const pick = (spec, centre) => {
      for (let size = spec.size; size >= spec.min; size--) {
        const l = centre ? layoutMeme(size, MEME_PANEL_SPEC.size)
                         : layoutMeme(MEME_CENTRE_SPEC.size, size);
        if (!bad(l, centre)) return size;
      }
      return spec.min;
    };
    const centreSize = bad(first, true) ? pick(MEME_CENTRE_SPEC, true) : MEME_CENTRE_SPEC.size;
    const panelSize = bad(first, false) ? pick(MEME_PANEL_SPEC, false) : MEME_PANEL_SPEC.size;
    const l = layoutMeme(centreSize, panelSize);
    return { ...l, overflow: l.over };
  }

  // The ink a run of lines actually covers, which is what the coral box is
  // padded around. The Food card's boxes are built from the FACE's band so
  // they hold still as the words change; this box is a HIGHLIGHT behind the
  // words rather than a row in a rhythm, so it hugs what is drawn -- which
  // is also what reproduces the supplied example exactly: an all-caps title
  // inks 58 tall and sits in a 130 box, i.e. 36 of padding each side.
  function inkBand(lines, st, size) {
    setStyle(st, size);
    let asc = 0, desc = 0;
    for (const ln of (lines.length ? lines : ['H'])) {
      const m = ctx.measureText(ln || 'H');
      asc = Math.max(asc, m.actualBoundingBoxAscent || size * 0.7);
      desc = Math.max(desc, m.actualBoundingBoxDescent || 0);
    }
    return { asc, desc };
  }

  /* ---------- Commercial Break ----------
   *
   * The FIFTH layout, and like the Quote, Text and Meme cards it is a layout
   * and a set of blocks, never a second editor. Every number is measured off
   * the two supplied 1200x1500 examples, so they are canvas pixels already:
   * the ground is rgb(66,75,166) -- the brand's #424CA7 -- the lockup's ink
   * runs x 98..408 y 82..146 at an aspect of 4.785 against the supplied
   * artwork's own 4.822, the coral box is x 65..925 from y190, the photo
   * well's measure is the card's own 1000, and the white headline box is
   * x 261..1169 with its foot on 1380.
   *
   * WHAT IS NOT COPIED is the padding. The example WITH an eyebrow carries 18
   * above it and 25 under the title; the one WITHOUT carries a symmetric
   * 36/36. Those cannot both be right, and the brief asks for equal padding,
   * so 36 is taken as the spec and the box's HEIGHT follows its content --
   * which is also what makes the eyebrow genuinely optional rather than a
   * line that leaves a hole behind it.
   */
  // The lockup, drawn at the width its ink measures on the examples. The
  // file is pre-sized to twice that by assets/franchises/build-logo.py.
  const CB_LOGO_X = 100;
  const CB_LOGO_Y = 82;
  const CB_LOGO_W = 311;

  // The coral box. Its left edge bleeds 35px INSIDE the card's own 100px
  // margin while the type pens on that margin, so the box reads as a
  // highlight behind the words rather than a panel they sit in -- and the
  // type stays on the same axis as the lockup above it. Its width is fixed
  // rather than fitted: both examples hold it at 860 whether the line is
  // "Our 1 Question for" or the title twice its length.
  const CB_BOX_X = 65;
  const CB_BOX_W = 860;
  const CB_BOX_TOP = 190;
  const CB_PEN = 100;                       // the card's own margin
  // PADDING IS ON THE ADVANCE, never on the ink -- the Food card's rule, for
  // its reason: an `M` and an `A` have different side bearings. The example's
  // own title inks 787 and ADVANCES 798, and its visible right padding
  // measures 38, so a column cut 35 from the box edge wraps a title the
  // design sets on one line. 20 is the advance-side padding at which the
  // example's title fits with room to spare and its INK still lands 35 in
  // from the box, which is what the eye reads.
  const CB_BOX_RIGHT_PAD = 20;
  const CB_PAD = 36;                        // symmetric, from the no-eyebrow example
  const CB_GAP = 21;                        // eyebrow ink bottom to title ink top

  // THE PHOTOGRAPH IS A FIXED RECT AND BOTH BOXES SIT IN FRONT OF IT. That
  // is the composition the references draw and it is measured rather than
  // inferred: scanning EX1 and EX2 for colour runs puts the picture at
  // x 98..1101, y 278..1344 in BOTH -- identical with an eyebrow and
  // without -- while the coral box runs to y356 / y319 and the white box
  // from y1057. So the coral box hangs over the picture's top by 78px with
  // an eyebrow and 41 without, and the white box covers its foot and runs
  // 36px past it.
  // It was built the other way first, starting under the coral box and
  // ending on 1380, which made the card read as three stacked bands and
  // moved the frame whenever the eyebrow was switched off.
  // Only the TOP is a number of its own: the width is the card's existing
  // 1000px measure and the foot is the white box's own foot less its
  // padding (1380 - 36).
  const CB_FOOT = 1380;
  const CB_PHOTO_X = BOX_LEFT;              // 100, the card's own margin
  const CB_PHOTO_W = BOX_W;                 // 1000
  const CB_PHOTO_Y = 278;                   // measured, identical in both
  const CB_PHOTO_H = 1066;                  // to 1344 = CB_FOOT - CB_PAD

  // The white headline box, bottom-anchored. Measured x 261..1169 with the
  // ink 40 in from the left and 37 from the right, so one pad of 40.
  const CB_HEAD_X = 261;
  const CB_HEAD_W = 908;
  const CB_HEAD_PAD = 40;
  const CB_HEAD_MAX_LINES = 4;

  // The arrow is INLINE -- the last glyph of the headline's last line, which
  // is what both examples show and what makes it wrap with the words rather
  // than float beside them. It is a DRAWN PATH, never a glyph: the Food
  // card's star rule, for its reason -- a font renders differently wherever
  // the tool is opened, and U+2192 is not in the committed subset at all.
  const CB_ARROW = '\u2192';

  /* ---------- the Commercial Break QUOTE card ---------- */

  // THE SECOND CARD TYPE, and a sixth LAYOUT in the one engine rather than a
  // second editor -- the rule the Quote, Text, Meme and Title cards all
  // follow. It is the ANSWER card: a photograph across the top, a coloured
  // ground under it, a white box carrying the quote, a coloured eyebrow
  // overlapping that box's upper-left, an optional framed inset and the
  // lockup bottom-left.
  //
  // EVERY NUMBER IS MEASURED off the three supplied 1200x1500 references,
  // one per colour treatment, by scanning each for runs of colour. They
  // agree to the pixel on almost everything, which is what makes ONE master
  // layout honest; where they disagreed the brief asked for a correction and
  // each is named below.
  //
  // THE PHOTOGRAPH is full-bleed across the top -- the references carry it
  // to all three edges -- and the ground block begins where it ends. That
  // edge measured 976 on the blue and coral references and 990 on the
  // yellow; 976 is taken, being two of the three.
  const CBQ_GROUND_TOP = 976;

  // THE WHITE QUOTE BOX. x 82..1153 and a foot on 1305, identical in all
  // three. Unlike the Title card's two boxes this one is FIXED WIDTH and not
  // fitted to its longest line -- the brief asks for its established
  // horizontal width to be maintained -- and it grows UPWARD from the foot
  // as the quote gets longer.
  const CBQ_BOX_X = 82;
  const CBQ_BOX_W = 1072;
  const CBQ_BOX_FOOT = 1306;
  // The type's ink inset from the box's left edge. The references ink their
  // five lines at x 112..115, a spread that is the design tool NOT aligning
  // them; this card aligns by INK (`st.inkLeft`), so one number puts every
  // line on one edge. 31 lands the ink on 113, the middle of that spread.
  const CBQ_PAD_X = 31;
  // The box's vertical padding, measured against the FACE's own band rather
  // than the line's ink -- the Food card's rule, for its reason: a quote
  // whose first line happens to carry no tall glyph must not get a shorter
  // box. At 76px the band is asc 56 / desc 16, and the reference's box
  // (847..1305 around baselines 961..1265) solves to exactly these two.
  const CBQ_PAD_TOP = 58;
  const CBQ_PAD_BOT = 25;

  // THE QUOTE, SOLVED rather than eyeballed, three ways that agree:
  // the five reference lines' ink widths fit 76px to a mean error of 1.2px;
  // their ink BAND heights fit 75-76 to 0.4px; and the measured line pitch
  // is 76, which at leading 1.00 is the size itself. The floor is 62 --
  // fourteen points, a little more than the Title headline's ten, because a
  // quote is the card's whole content and has further to fall.
  const CBQ_SIZE = 76;
  const CBQ_SIZES = [76, 74, 72, 70, 68, 66, 64, 62];

  // THE EYEBROW. Box x 70..564 and y 784..**878** in all three, and that
  // height is a CORRECTION: it was first read as 68, because the column the
  // scan ran down crossed the white quote box, whose top is 847, and stopped
  // there. Read at x 76 -- left of that box -- the coral runs to 878. So the
  // box is 95 tall, it is painted OVER the white box rather than above it,
  // and it overlaps that box's top by 31. With 68 the words sat flush on the
  // box's own foot, which is exactly the fault the brief reports.
  //
  // Its text inks x 115..461 with a cap of 38, which is 57px Black (the cap
  // is 0.65em, so 38/0.65 = 58.5, and 57 is what also reproduces the width at
  // the family's own 0.04 tracking).
  //
  // THE BOX FITS ITS TEXT, by request, which is the Title card's own rule --
  // both of its boxes fit their longest line -- rather than the references'
  // fixed 494. That is a deliberate deviation: the references pad their own
  // label 45 on the left and 102 on the right, so centring it inside that box
  // would have taken the words off the single left edge the lockup, the
  // eyebrow and the quote all share. Fitting gives equal padding AND keeps
  // the edge.
  //
  // The numbers are canvas pixels rather than em factors, as every other
  // number on this card is: the eyebrow has no size ladder, so there is
  // nothing for a factor to travel with. 95 is the cap plus 28.5 each side at
  // 57px, which is what the references measure.
  const CBQ_EYE_X = 71;
  const CBQ_EYE_PAD_X = 44;
  const CBQ_EYE_H = 95;
  const CBQ_EYE_OVERLAP = 31;       // how far it sits over the white box
  const CBQ_EYE_SIZE = 57;

  // THE INSET IMAGE'S FRAME IS ONE FIXED SIZE, 322x485 at (832, 66), which
  // is the rect all three references draw to the pixel.
  //
  // THAT SIZE IS A CORRECTION, and the arithmetic is what makes it one. The
  // frame was first read as "322 wide with a uniform 20 border grown from
  // the artwork", because the references measure 20 at the sides and 31 at
  // the top and foot and the difference looked like a border that was not
  // uniform. It is not: their artwork is 281x423, which is a 2:3 book cover,
  // CONTAINED and centred in a fixed 322x485 frame -- (322-281)/2 is 20.5
  // and (485-423)/2 is 31. One fixed frame with the picture inside it
  // explains both numbers, and it is what the brief now asks for outright.
  //
  // So the artwork is CONTAINED, never cover-cropped: a book's title and its
  // author's name are the whole point of putting it on the card, and the
  // letterbox either side is simply more of the border. Zoom above 1 crops
  // deliberately and Reset undoes it.
  const CBQ_INSET_X = 832;
  const CBQ_INSET_TOP = 66;
  const CBQ_INSET_W = 322;
  const CBQ_INSET_H = 485;
  const CBQ_INSET_BORDER = 20;
  // The least air the frame keeps off the card's edges, and it is DERIVED
  // rather than chosen: the reference's own right edge is 1154 against the
  // Instagram grid's cut line at 1162.5, so the design itself leaves 8.5.
  // The frame may be moved anywhere that keeps the whole of it -- border
  // included -- inside that crop and clear of the quote's own stack.
  const CBQ_INSET_EDGE = 8;

  // The lockup. The Quote references ink it at x 87 (blue) and x 110 (the
  // other two) -- the transparent-padding difference the brief asks to be
  // accounted for -- so it is drawn at the TITLE card's own x and width,
  // which puts the visible mark on one left edge across both card types in
  // the same carousel. Its y is the references' own measured ink top.
  const CBQ_LOGO_Y = 1375;

  // THE SPACING IS THE TODAY TEMPLATES', by request, and that is a design
  // decision taken OVER the references rather than from them. The weight was
  // never the difference -- these three blocks and the TODAY headline are all
  // Source Sans 3 Black 900 -- but the two spacing controls were: this card
  // shipped at `tracking: 0` with a null `wordSpace`, the face's own, which
  // is what reproduced the supplied examples to the pixel (EX1's title inks
  // 789px wide and the engine drew 789). Set beside a TODAY card the two read
  // as different typography all the same, and the templates were asked to
  // read as one family.
  // Measured, so the size of the change is on the record: Source Sans 3 Black
  // measures its own space at exactly 0.200em, and `wordSpace` is the TOTAL
  // advance rather than an increment, so the TODAY headline's 0.210 is only
  // +0.88px at 88px. The LETTER spacing is the bigger half -- 0.01em is
  // +0.88px between every pair at 88px, and the eyebrow's 0.04em is +2.00px
  // at 50px, which is what the eye reads first.
  // The title and the headline are 88px display type and take the TODAY
  // HEADLINE's pair; the eyebrow takes the TODAY EYEBROW's. Case is NOT
  // matched: the TODAY eyebrow is uppercased and both references set this one
  // in sentence case, so it stays as it is -- matching spacing is not
  // matching case.
  const CB_EYEBROW = { family: SANS, weight: 900, size: 50, leading: 1.10,
                       tracking: 0.04, wordSpace: 0.240 };
  const CB_TITLE = { family: SANS, weight: 900, size: 88, leading: 1.00,
                     tracking: 0.01, wordSpace: 0.210 };
  const CB_HEAD = { family: SANS, weight: 900, size: 88, leading: 1.00,
                    tracking: 0.01, wordSpace: 0.210 };

  // The three boxes a Commercial Break card is built from, each derived
  // rather than placed: change the type and every edge follows.
  function cbTextBox() {
    return { ...CB_TITLE, inkLeft: true, boxLeft: CB_PEN,
             boxW: CB_BOX_X + CB_BOX_W - CB_BOX_RIGHT_PAD - CB_PEN };
  }
  function cbEyebrowBox() {
    return { ...CB_EYEBROW, inkLeft: true, boxLeft: CB_PEN,
             boxW: CB_BOX_X + CB_BOX_W - CB_BOX_RIGHT_PAD - CB_PEN };
  }
  function cbHeadBox() {
    return { ...CB_HEAD, inkLeft: true, boxLeft: CB_HEAD_X + CB_HEAD_PAD,
             boxW: CB_HEAD_W - CB_HEAD_PAD * 2 };
  }

  // The QUOTE card's two blocks. Both take the Title card's own spacing --
  // tracking 0.01 with a 0.210em word space on the quote, 0.04 / 0.240 on
  // the eyebrow -- because the two card types sit in one carousel and were
  // asked to read as one family. Measured, that costs the reference's own
  // five lines 0.8% of their width against the 0.005 tracking that fits
  // them best, which is inside the slop of measuring a JPEG and the same
  // order the Jenna & Sheinelle headline already accepts.
  const CBQ_QUOTE = { family: SANS, weight: 900, size: CBQ_SIZE, leading: 1.00,
                      tracking: 0.01, wordSpace: 0.210 };
  const CBQ_EYEBROW = { family: SANS, weight: 900, size: CBQ_EYE_SIZE,
                        leading: 1.00, tracking: 0.04, wordSpace: 0.240 };
  // THE LEFT PAD IS CONDITIONAL ON THE MARK BEING THERE, and that is the whole
  // of it: a hang belongs outside the TEXT column, never outside the box's own
  // internal padding, and no room is reserved for a character the writer has
  // not typed. The rule is recorded at the head of this file, because it
  // governs every template that sets type in a box.
  //
  // Measured on the rendered card, which is what made it a fault rather than a
  // preference: with a fixed pad of 45 the letters inked on x 128 and the
  // mark's own ink on 89, which is SEVEN pixels inside a box whose edge is 82,
  // against a right pad of 31. The mark was pressed on the box.
  //
  // So the pad is DERIVED from the glyphs rather than written down:
  //
  //   no opening mark -> CBQ_PAD_X, equal to the right pad. Nothing reserved,
  //                      the measure is the full 1010, and the box reads 31/31.
  //   an opening mark -> CBQ_PAD_X + the mark's own measured REACH, so its ink
  //                      lands on the same 31 the right pad keeps and the
  //                      first LETTER still inks on the column every line
  //                      below it inks on. 70 and a 971 measure at 76px.
  //
  // It is recomputed per candidate SIZE, so the 31 holds at the floor as well
  // as at the top of the ladder -- the hang shrinks with the type, and a pad
  // frozen at 76 would leave a 62px mark adrift of the edge it is aligned to.
  // And it moves when the writer adds or deletes the mark, which re-wraps the
  // copy: that is a change the writer can SEE themselves making, which is what
  // separates it from a column that moved under them for no visible reason.
  function cbqLeadReach(text, st, size, flags) {
    if (!text || !HANG_OPEN.test(text)) return 0;
    // THE PROBE IS THE BLOCK'S FIRST TWO CHARACTERS, never the wrapped first
    // line, and that is what breaks the circularity: the measure decides the
    // wrap, so the wrap cannot be allowed to decide the measure. Two
    // characters is all the hang depends on -- the mark's advance and its kern
    // with the letter after it -- and they are the same two however the copy
    // breaks.
    const face = flags && flags.length
      ? variants(st)[(flags[0] || 0) & EM_FACE] : st;
    const pair = text.slice(0, 2);
    // The mark's advance including that kern, less its own left bearing (its
    // ink starts inside its advance), plus the first letter's bearing, which
    // `hangShift()` takes off to put the letter's ink on the column. What is
    // left is the distance from the letter's ink to the mark's ink -- the
    // visible reach, which is the only thing the padding has to clear.
    return leadHang(pair, face, size)
      - opticalLeft(text.charAt(0), face, size)
      + opticalLeft(text.slice(1, 2), face, size);
  }
  function cbqQuoteBox(reach) {
    const lead = CBQ_PAD_X + (reach || 0);
    return { ...CBQ_QUOTE, inkLeft: true, boxLeft: CBQ_BOX_X + lead,
             boxW: CBQ_BOX_W - lead - CBQ_PAD_X };
  }
  function cbqEyebrowBox() {
    return { ...CBQ_EYEBROW, inkLeft: true, boxLeft: CBQ_EYE_X + CBQ_EYE_PAD_X,
             // The eyebrow does not wrap: it grows its box rightward
             // instead, so its measure is the whole card less its own pads.
             boxW: W - CBQ_EYE_X - CBQ_EYE_PAD_X * 2 };
  }

  // The arrow's own advance, so the headline can reserve room for it on the
  // line it will be drawn after.
  function cbArrowW(size) { return size * 0.62; }
  function cbArrowGap(size) { return size * 0.24; }

  // THE HEADLINE IS BALANCED, NOT MERELY WRAPPED, and it may step down a
  // size to fill its box. Greedy wrapping packs each line to the measure and
  // strands whatever is left, which on a card whose white box is a FIXED
  // 908 wide shows as a ragged right edge and, at worst, a last line
  // carrying one word -- the complaint this answers.
  //
  // It is the COVER CARD'S rule, ported with its reasoning: a small DP over
  // the break opportunities choosing, among the ways to set the copy in the
  // number of lines greedy already needs, the one that minimises the sum of
  // the squared slack. That is legal HERE and was rejected on the TODAY
  // headline card for a reason worth keeping straight: that card is centred
  // display type over a photograph, where a descending rag is the design and
  // minimising variance measured as a zigzag. This one is set left inside a
  // box of its own, where a short line is simply white space.
  //
  // Two things are folded into the cost that the Cover card has no need of:
  // the ARROW's room comes off the LAST line's measure rather than being
  // pushed for afterwards, so the break that makes room for it is chosen
  // with the rest; and a line that ends on a function word is charged for
  // it, using the PHRASE_WORDS list the editorial pass already keeps,
  // because "no awkward breaks" is an editorial fault and not a geometric
  // one.
  const CB_PHRASE_FRAC = 0.18;      // a bad break costs a line 18% short

  // Greedy wrapping across the writer's breaks -- the eyebrow and the name.
  function cbWrapHard(text, st, size, flags) {
    const out = [];
    for (const sg of hardSplit(text, flags)) {
      if (!sg.text.trim()) { out.push(''); continue; }
      out.push(...wrap(sg.text, st, size, st.boxW, sg.flags));
    }
    return out.length ? out : [''];
  }

  // And balancing across them -- the headline. The arrow's shortened
  // measure belongs to the LAST line of the LAST piece and nowhere else.
  function cbBalanceHard(text, st, size, maxW, lastW, flags) {
    const segs = hardSplit(text, flags);
    const out = [];
    segs.forEach((sg, i) => {
      const last = i === segs.length - 1;
      if (!sg.text.trim()) { out.push(''); return; }
      out.push(...cbBalance(sg.text, st, size, maxW, last ? lastW : maxW, sg.flags));
    });
    return out.length ? out : [''];
  }

  function cbBalance(text, st, size, maxW, lastW, flags) {
    setStyle(st, size);
    const greedy = wrap(text, st, size, maxW, flags);
    const ops = breakOps(text);
    const n = ops.length;
    const k = greedy.length;
    if (k < 2 || !n) return greedy;
    // Start positions: 0, then one past each break opportunity.
    const pos = [0];
    for (const b of ops) pos.push(b + 1);
    const endAt = (j) => (j === n ? text.length : ops[j]);
    const cache = new Map();
    const width = (i, j) => {
      const key = i * (n + 2) + j;
      let v = cache.get(key);
      if (v === undefined) {
        v = measureFlagged(text.slice(pos[i], endAt(j)),
                           flags ? flags.slice(pos[i], endAt(j)) : null, st, size);
        cache.set(key, v);
      }
      return v;
    };
    const badBreak = (j) => {
      if (j >= n) return false;                   // the last line ends nothing
      const before = text.slice(0, ops[j]).split(/\s+/).pop();
      return endsPhrase(before);
    };
    const phraseCost = Math.pow(maxW * CB_PHRASE_FRAC, 2);
    const INF = Infinity;
    // best[l][i]: the cost of setting from start i in exactly l lines.
    const best = Array.from({ length: k + 1 }, () => new Array(n + 2).fill(INF));
    const cut = Array.from({ length: k + 1 }, () => new Array(n + 2).fill(-1));
    best[0][n + 1] = 0;
    for (let l = 1; l <= k; l++) {
      for (let i = n; i >= 0; i--) {
        for (let j = i; j <= n; j++) {
          const lim = l === 1 ? lastW : maxW;
          const w = width(i, j);
          if (w > lim && j > i) break;
          const rest = best[l - 1][j + 1];
          if (rest === INF) continue;
          const slack = Math.max(0, lim - w);
          const cost = rest + slack * slack + (badBreak(j) ? phraseCost : 0);
          if (cost < best[l][i]) { best[l][i] = cost; cut[l][i] = j; }
        }
      }
    }
    if (best[k][0] === INF) return greedy;
    const breaks = [];
    let i = 0;
    for (let l = k; l >= 1; l--) {
      const j = cut[l][i];
      if (j < n) breaks.push(ops[j]);
      i = j + 1;
    }
    return sliceLines(text, breaks);
  }

  // BOTH BOXES FIT THEIR LONGEST LINE, and that is measured off the
  // references rather than chosen. Scanning each box for the ink inside it:
  // EX1's headline box runs x 261..1169 and its last line inks to 1132, so
  // 37px of padding on the left and 37 on the right; its coral box runs
  // 65..925 and its title inks to 888, 34 and 37. The SHORTER lines simply
  // sit inside -- 87 and 63 on the headline's first two lines, 417 on the
  // eyebrow. So the design's answer to a short line is a NARROWER BOX, not
  // bigger type, and the fixed widths become CEILINGS.
  // The wrapping MEASURE is untouched, so the box follows the type rather
  // than the type following the box.
  function cbWidest(lines, st, size, flags, extraLast, inkRight) {
    setStyle(st, size);
    let wide = 0;
    let at = 0;
    for (let i = 0; i < lines.length; i++) {
      const f = flags ? flags.slice(at, at + lines[i].length) : null;
      // A line is drawn its own BEARING further left, so what it occupies
      // from the box's edge is the advance less that -- measured the other
      // way the right pad would grow by up to 6px and the equal padding
      // would go again.
      const w = measureFlagged(lines[i], f, st, size)
        - (st.inkLeft ? opticalLeft(lines[i], st, size) : 0)
        - (inkRight ? opticalRight(lines[i], st, size) : 0)
        + (i === lines.length - 1 ? (extraLast || 0) : 0);
      at += lines[i].length + 1;
      wide = Math.max(wide, w);
    }
    return wide;
  }

  // HOW EVEN THE LINES ARE: the shortest against the LONGEST, not against
  // the measure. That is the right question once the box fits its own
  // longest line, because a line short of the MEASURE costs nothing any
  // more -- the box simply ends sooner -- while a line short of its
  // NEIGHBOURS is the ragged setting the eye reads. It is the repository's
  // own `TYPESET.evenFloor` idea, applied here as a number rather than a
  // gate. The last line carries the arrow, which is part of its length.
  function cbEven(lines, st, size, flags, extraLast) {
    setStyle(st, size);
    let lo = Infinity;
    let hi = 0;
    let at = 0;
    for (let i = 0; i < lines.length; i++) {
      const w = measureFlagged(lines[i],
                               flags ? flags.slice(at, at + lines[i].length) : null, st, size)
        + (i === lines.length - 1 ? (extraLast || 0) : 0);
      at += lines[i].length + 1;
      lo = Math.min(lo, w);
      hi = Math.max(hi, w);
    }
    return hi > 0 ? lo / hi : 1;
  }

  // THE LADDER IS BOUNDED AND DOES NOT CHASE FILL. 88 is the brief's size
  // and is what a headline is set in unless there is a fault to answer, and
  // the floor is **78** -- ten points, which is the most the type may lose.
  // Two things justify a step down and nothing else does:
  //   a FIFTH LINE, which the card cannot show at all, and
  //   a RAGGED SETTING that a smaller size measurably evens out.
  // Filling the measure is NOT one of them: with the box fitted to its own
  // longest line, a short line makes a narrower box rather than white space,
  // so shrinking the type to lengthen a line would be the "stretching to
  // eliminate every bit of white space" this card is asked not to do.
  const CB_HEAD_SIZES = [88, 86, 84, 82, 80, 78];
  // A setting is even enough to leave alone at or above CB_HEAD_EVEN;
  // below it a smaller size is taken ONLY if it is better by
  // CB_HEAD_EVEN_GAIN, and the GAIN is what does the real work -- the
  // threshold only decides whether to look. Measured over the ten-headline
  // corpus at the card's own spacing, a step is spent on exactly ONE of
  // them, and only because it REDUCES A LINE -- which is the only honest
  // reason to spend type size:
  //   "Who would you cast as the lead in a remake" sets three lines at
  //   0.880 from 88 all the way down to 82, then TWO at 0.984 from 80, a
  //   gain of +0.104 -- comfortably past the 0.08 a step has to earn.
  // THE OTHER WORKED EXAMPLE IS ONE THE LADDER DECLINES, which is as useful
  // to record as one it takes:
  //   "What was the hardest scene to shoot and why do you think that was"
  //   sets FOUR lines at every size in the ladder, 0.651 at 88 to 0.662 at
  //   82 -- a best available gain of +0.010, nowhere near 0.08 -- so 88
  //   stands and the copy is set raggedly rather than shrunk for nothing.
  //   It used to step to 78 and three lines at 0.92; the TODAY templates'
  //   spacing made its lines wider and put three lines out of the bounded
  //   ladder's reach (it would take about 76px, and the floor is 78 by
  //   request). The balancer is NOT leaving evenness on the table there --
  //   measured, its four-line setting ties the evenest legal four-line
  //   split at 0.651, so the phrase penalty costs nothing and there is no
  //   free improvement to be had inside the floor.
  // The reference card is 0.96 at 88 and never moves.
  const CB_HEAD_EVEN = 0.90;
  const CB_HEAD_EVEN_GAIN = 0.08;

  // THE BOX IS A CEILING AND NOT A SUGGESTION. `CB_HEAD_W - CB_HEAD_PAD * 2`
  // IS the wrapping measure, so this is exactly the condition under which
  // `Math.min(CB_HEAD_W, ...)` caps the box and the content is drawn outside
  // it -- the flag is tied to the visible fault rather than approximating it.
  // The ARROW is what reaches it: it reserves 0.86em on the last line, and
  // `cbArrowRoom()` cannot push a word down to make room once the copy is
  // already at four lines. The type alone cannot -- `wrap()` breaks inside
  // an over-long word, so no line is ever wider than the measure.
  function cbOverBox(ink) {
    return Math.round(ink + CB_HEAD_PAD * 2) > CB_HEAD_W;
  }

  function cbTitleSize(text, st, flags) {
    if (!text.trim()) return CB_TITLE.size;
    for (const size of CB_HEAD_SIZES) {
      if (cbWrapHard(text, { ...st, size }, size, flags).length <= 1) return size;
    }
    return CB_HEAD_SIZES[0];
  }

  // The ladder's CANDIDATES, one per size, extracted from the chooser below
  // so the suite can read the ladder's REASONING and not only its outcome:
  // which sizes fit, how even each one would be, and therefore why a step
  // was or was not taken. Re-implementing the sweep beside the engine would
  // eventually disagree with it, which is the same reason `meme.measure`
  // exists. Pure extraction -- `cbHeadLines()` is the identical function it
  // was, and the recorded hashes say so.
  function cbHeadCands(text, flags, st) {
    const arrow = shown.cbArrow && !!text.trim();
    const cands = [];
    for (const size of CB_HEAD_SIZES) {
      const sized = { ...st, size };
      const extra = arrow ? cbArrowW(size) + cbArrowGap(size) : 0;
      const lastW = st.boxW - extra;
      let lines = cbBalanceHard(text, sized, size, st.boxW, lastW, flags);
      // The DP can only fail back to greedy, which knows nothing of the
      // arrow; push the last word down for it, as the card always did.
      if (arrow) lines = cbArrowRoom(lines, sized, size, lastW);
      // FITTING, not filling. "Does the arrow fit the last line" is the same
      // kind of question as "is it within four lines" -- a layout that fails
      // either is not a layout this card can draw -- so it joins the ladder's
      // own test and a step may be spent on it. `cbEven()` is untouched: the
      // type is still never spent on filling the measure.
      const overLines = lines.length > CB_HEAD_MAX_LINES;
      const overBox = cbOverBox(cbWidest(lines, sized, size, flags, extra));
      const over = overLines || overBox;
      cands.push({ size, lines, over, overLines, overBox,
                   even: over ? 0 : cbEven(lines, sized, size, flags, extra) });
    }
    return cands;
  }

  function cbHeadLines(text, flags, st) {
    const cands = cbHeadCands(text, flags, st);
    const fits = cands.filter((c) => !c.over);
    // Nothing fits in four lines at any size: keep the brief's own, warn,
    // and do not shrink for an improvement that is not there.
    if (!fits.length) return cands[0];
    // The largest that fits. Taken outright when it is even enough, which
    // is the ordinary case and what keeps the reference card at 88.
    const top = fits[0];
    if (top.even >= CB_HEAD_EVEN) return top;
    // Otherwise the evenest, and the largest of those -- but only if it is
    // better by a margin, or 88 stands.
    let best = top;
    for (const c of fits) if (c.even > best.even + CB_HEAD_EVEN_GAIN) best = c;
    return best;
  }

  // THE ARROW RESERVES ROOM ON THE LAST LINE ONLY, which is where it is
  // drawn. Taking the reserve off every line would cost the whole block
  // width for a mark that touches one line, and would re-break copy that had
  // nothing to do with it.
  function cbArrowRoom(lines, st, size, room) {
    let out = lines;
    let guard = 0;
    while (guard++ < CB_HEAD_MAX_LINES) {
      const last = out[out.length - 1] || '';
      setStyle(st, size);
      if (measureFlagged(last, null, st, size) <= room) break;
      if (out.length >= CB_HEAD_MAX_LINES) break;
      const cutAt = last.lastIndexOf(' ');
      if (cutAt < 0) break;
      out = out.slice(0, -1).concat([last.slice(0, cutAt)], [last.slice(cutAt + 1)]);
    }
    return out;
  }

  function layoutCommercial() {
    const eyeSt = cbEyebrowBox();
    const titleSt = cbTextBox();
    const headSt = cbHeadBox();

    const eyeRich = blockRich(EDIT.cbEyebrow);
    const titleRich = blockRich(EDIT.cbTitle);
    const headRich = blockRich(EDIT.cbHead);
    const eyeText = shown.cbEyebrow ? eyeRich.text : '';
    const titleText = titleRich.text;
    const headText = headRich.text;
    const eyeFlags = shown.cbEyebrow ? emFlags(eyeRich.flags) : null;
    const titleFlags = emFlags(titleRich.flags);
    const headFlags = emFlags(headRich.flags);

    // AN EMPTY BLOCK RESERVES ITS PLACEHOLDER'S LINES, which is the rule
    // every other block in the engine follows and the one this layout was
    // missing: with no lines at all a block has no baselines, and
    // placeEditable() falls back to `H - 200`, so clearing the eyebrow's
    // copy sent its editable to the FOOT of the card where nothing could be
    // typed into it. The lines reserved here are blank -- the block below
    // still draws nothing until there are words -- so only the geometry is
    // kept, which is what the writer clicks.
    const eyeLines = !shown.cbEyebrow ? []
      : eyeText.trim() ? cbWrapHard(eyeText, eyeSt, eyeSt.size, eyeFlags)
      : placeholderLines(EDIT.cbEyebrow, eyeSt, eyeSt.size);
    // THE NAME SHRINKS BEFORE IT WRAPS. It takes the headline's own bounded
    // ladder -- 88 down to 78, ten points, which is the approved limit --
    // for the largest size that sets it on ONE line, and only wraps when
    // even 78 will not hold it. That keeps the coral box near the depth the
    // references measure for an ordinary name, and the name can never be
    // set smaller than the headline's own floor, so the hierarchy holds.
    titleSt.size = cbTitleSize(titleText, titleSt, titleFlags);
    const titleLines = titleText.trim()
      ? cbWrapHard(titleText, titleSt, titleSt.size, titleFlags)
      : placeholderLines(EDIT.cbTitle, titleSt, titleSt.size);

    // The headline is balanced and may take a smaller size to fill its box;
    // everything about that is in cbHeadLines(). An EMPTY headline reserves
    // its placeholder at the brief's own size, unswept, because there is
    // nothing yet to fit.
    const headPick = headText.trim() ? cbHeadLines(headText, headFlags, headSt) : null;
    if (headPick) headSt.size = headPick.size;
    let headLines = headPick ? headPick.lines
      : placeholderLines(EDIT.cbHead, headSt, headSt.size);
    // The slice is gated on the LINE COUNT and not on `overflow`: a card
    // whose content overruns the box's EDGE still has four lines or fewer
    // and must not be truncated as well.
    const overLines = headLines.length > CB_HEAD_MAX_LINES;
    if (overLines) headLines = headLines.slice(0, CB_HEAD_MAX_LINES);

    /* --- the coral box, which GROWS DOWNWARD from a fixed top --- */
    const eyeBand = inkBand(eyeLines, eyeSt, eyeSt.size);
    const titleBand = inkBand(titleLines, titleSt, titleSt.size);
    const eyePitch = eyeSt.size * eyeSt.leading;
    const titlePitch = titleSt.size * titleSt.leading;

    let y = CB_BOX_TOP + CB_PAD;
    const eyeBaselines = [];
    if (eyeLines.length) {
      for (let i = 0; i < eyeLines.length; i++) eyeBaselines[i] = y + eyeBand.asc + i * eyePitch;
      y = eyeBaselines[eyeBaselines.length - 1] + eyeBand.desc + CB_GAP;
    }
    const titleBaselines = [];
    for (let i = 0; i < titleLines.length; i++) titleBaselines[i] = y + titleBand.asc + i * titlePitch;
    const boxBottom = titleBaselines[titleBaselines.length - 1] + titleBand.desc + CB_PAD;
    // The SAME pad on each side, the pen inset the box already has
    // (CB_PEN - CB_BOX_X = 35). Not CB_BOX_RIGHT_PAD: that is 20 and it
    // governs the wrapping COLUMN rather than the box's edge -- measured,
    // reusing it here put the title's ink 23 from the right against the
    // reference's 37, where 35 lands it on 38.
    const coralInk = Math.max(
      cbWidest(eyeLines, eyeSt, eyeSt.size, eyeText.trim() ? eyeFlags : null),
      cbWidest(titleLines, titleSt, titleSt.size, titleText.trim() ? titleFlags : null));
    const coralW = Math.min(CB_BOX_W,
      Math.round(coralInk + (CB_PEN - CB_BOX_X) * 2));
    const coralRect = { x: CB_BOX_X, y: CB_BOX_TOP,
                        w: coralW, h: boxBottom - CB_BOX_TOP };

    /* --- the headline box, which GROWS UPWARD from a fixed foot --- */
    const headBand = inkBand(headLines, headSt, headSt.size);
    const headPitch = headSt.size * headSt.leading;
    const inkH = headBand.asc + headBand.desc + (headLines.length - 1) * headPitch;
    // THE ARROW IS HELD, never drawn outside the box -- the picture's own
    // rule. Typing can no longer reach this: the ladder rejects a size whose
    // last line leaves no room for the mark, so a card that is typed either
    // fits the arrow or is refused outright. What it answers is a card
    // LOADED with more copy than fits, which is not an edit and is not
    // refused; there this is what keeps the mark off the photograph.
    const wantArrow = !!(shown.cbArrow && headText.trim());
    const arrowFull = wantArrow
      ? cbArrowW(headSt.size) + cbArrowGap(headSt.size) : 0;
    const headFlagsOn = headText.trim() ? headFlags : null;
    const arrowHeld = wantArrow
      && cbOverBox(cbWidest(headLines, headSt, headSt.size, headFlagsOn, arrowFull));
    const arrowRoom = arrowHeld ? 0 : arrowFull;
    const headInk = cbWidest(headLines, headSt, headSt.size, headFlagsOn, arrowRoom);
    const headW = Math.min(CB_HEAD_W, Math.round(headInk + CB_HEAD_PAD * 2));
    const headRect = { x: CB_HEAD_X, w: headW,
                       h: inkH + CB_HEAD_PAD * 2 };
    headRect.y = CB_FOOT - headRect.h;
    const headBaselines = [];
    for (let i = 0; i < headLines.length; i++) {
      headBaselines[i] = headRect.y + CB_HEAD_PAD + headBand.asc + i * headPitch;
    }

    /* --- the photo well, between the two --- */
    // FIXED, and deliberately not derived from either box: the picture is
    // what the composition is layered over, so it must not move when the
    // eyebrow comes and goes.
    const well = { x: CB_PHOTO_X, y: CB_PHOTO_Y, w: CB_PHOTO_W, h: CB_PHOTO_H };

    /* --- the hard floor, in both directions --- */
    // The two boxes grow TOWARD each other -- the headline's upward from a
    // fixed foot, the coral one downward from a fixed top -- so one test
    // covers both. It names the TITLE because the headline box cannot be the
    // cause: four lines is its ceiling, so its top never falls below the
    // four-line position, and a collision means the coral box has come down
    // past that.
    // GENEROUS, deliberately: it catches the composition being destroyed,
    // not mere length. There is no reference for a tighter limit on the
    // coral box and inventing one would refuse copy the design allows, so
    // the structural collision is the limit -- the same shape as the text
    // card's logoGuard().
    const overBox = !!headText.trim() && (arrowHeld || cbOverBox(headInk));
    const boxesMeet = coralRect.y + coralRect.h > headRect.y;
    const where = overLines ? 'lines' : overBox ? 'box' : boxesMeet ? 'top' : null;

    const blocks = [
      // `want` is the overlay string these three blocks are rewrapped
      // against: their own lines PLUS the trailing hard break the canvas
      // drops, so syncEditableBreaks() still sees equal lengths.
      { name: 'cbEyebrow', el: EDIT.cbEyebrow,
        lines: eyeText.trim() ? eyeLines : [], baselines: eyeBaselines,
        st: eyeSt, size: eyeSt.size, ink: 'body', inkHex: cbPreset().eyebrow,
        visible: shown.cbEyebrow, want: wantText(eyeText, eyeLines),
        flags: sliceFlags(eyeText, eyeFlags, eyeLines) },
      { name: 'cbTitle', el: EDIT.cbTitle, lines: titleText.trim() ? titleLines : [],
        baselines: titleBaselines, st: titleSt, size: titleSt.size,
        ink: 'body', inkHex: cbPreset().title, visible: true,
        want: wantText(titleText, titleLines),
        flags: sliceFlags(titleText, titleFlags, titleLines) },
      { name: 'cbHead', el: EDIT.cbHead, lines: headText.trim() ? headLines : [],
        baselines: headBaselines, st: headSt, size: headSt.size,
        ink: 'body', inkHex: MEME_INK, visible: true,
        want: wantText(headText, headLines),
        flags: sliceFlags(headText, headFlags, headLines) },
    ];

    return { style: 'commercial', blocks, coralRect, headRect, well,
             arrow: wantArrow && !arrowHeld, arrowHeld,
             arrowBaseline: headBaselines[headBaselines.length - 1],
             arrowLast: headLines[headLines.length - 1] || '',
             overflow: !!where, overflowWhere: where, size: titleSt.size,
             logoTop: CB_LOGO_Y, logoH: 0 };
  }

  // THE QUOTE CARD'S LAYOUT. One master composition for all three colour
  // treatments: the preset changes five fills and the lockup file and NOTHING
  // about the geometry, which is the brief's own test and what the suite
  // asserts by laying the card out under each in turn and comparing rects.
  //
  // The white box is BOTTOM-ANCHORED and grows upward, which is the whole of
  // its sizing: a short quote gets a short box rather than a stretched one,
  // and a long quote eats upward into the photograph until the ceiling stops
  // it. Its WIDTH never moves -- the brief asks for that explicitly, and it
  // is the one place this card differs from the Title card, whose boxes fit
  // their own longest line.
  function layoutCbQuote() {
    const eyeSt = cbqEyebrowBox();

    // THE COPY IS READ BEFORE THE COLUMN IS BUILT, because the column is
    // derived from it -- whether it opens on a quotation mark, and how far
    // that mark's ink reaches. This used to be the other way round.
    const eyeRich = blockRich(EDIT.cbqEyebrow);
    const quoteRich = blockRich(EDIT.cbqQuote);
    const eyeText = shown.cbqEyebrow ? eyeRich.text : '';
    const quoteText = quoteRich.text;
    const eyeFlags = shown.cbqEyebrow ? emFlags(eyeRich.flags) : null;
    const quoteFlags = emFlags(quoteRich.flags);
    // An EMPTY block takes the no-mark column: the placeholder carries no
    // mark, and reserving a hang for one nobody typed is the fault this
    // card's own rule names.
    let quoteSt = cbqQuoteBox(cbqLeadReach(quoteText, CBQ_QUOTE, CBQ_SIZE, quoteFlags));

    // An empty block reserves its PLACEHOLDER's lines, the rule the Title
    // card's own eyebrow was missing: with no lines a block has no
    // baselines and placeEditable() sends its editable to the foot of the
    // card, where nothing can be typed back into it.
    const eyeLines = !shown.cbqEyebrow ? []
      : eyeText.trim() ? cbWrapHard(eyeText, eyeSt, eyeSt.size, eyeFlags)
      : placeholderLines(EDIT.cbqEyebrow, eyeSt, eyeSt.size);

    // The sweep hands back the STYLE it settled on as well as the lines, so
    // the column the lines were measured in is the column they are drawn in.
    // Recomputing the reach here instead would be a second place for the two
    // to disagree.
    const pick = quoteText.trim() ? cbqQuoteLines(quoteText, quoteFlags) : null;
    if (pick) quoteSt = pick.st;
    const quoteLines = pick ? pick.lines
      : placeholderLines(EDIT.cbqQuote, quoteSt, quoteSt.size);

    /* --- the white box, GROWING UPWARD from a fixed foot --- */
    const band = faceBand(quoteSt, quoteSt.size);
    const pitch = quoteSt.size * quoteSt.leading;
    const inkH = band.asc + band.desc + (quoteLines.length - 1) * pitch;
    const boxH = Math.round(inkH + CBQ_PAD_TOP + CBQ_PAD_BOT);
    const boxRect = { x: CBQ_BOX_X, y: CBQ_BOX_FOOT - boxH,
                      w: CBQ_BOX_W, h: boxH };
    const baselines = [];
    for (let i = 0; i < quoteLines.length; i++) {
      baselines[i] = boxRect.y + CBQ_PAD_TOP + band.asc + i * pitch;
    }

    /* --- the eyebrow, hung off the box's upper-left --- */
    // Its foot sits CBQ_EYE_OVERLAP inside the white box, so the two move
    // together however tall the box becomes -- one number rather than a
    // second anchor that could fall out of step.
    // MEASURED ON THE INK AT BOTH ENDS, and this is the one box in the engine
    // that is. The Title card's pad sits deliberately on the ADVANCE, because
    // a box fitted to a line of display type should not breathe in and out
    // with whichever glyph happens to end it. Here the box is a LABEL fitted
    // to its own letterforms and the brief asks for the two pads to read the
    // same, so the right bearing comes off as well -- measured, 45 and 48
    // become 45 and 45.
    const eyeInk = cbWidest(eyeLines, eyeSt, eyeSt.size,
                            eyeText.trim() ? eyeFlags : null, 0, true);
    const eyeW = Math.round(eyeInk + CBQ_EYE_PAD_X * 2);
    const eyeRect = { x: CBQ_EYE_X, y: boxRect.y + CBQ_EYE_OVERLAP - CBQ_EYE_H,
                      w: eyeW, h: CBQ_EYE_H };
    // THE LINE'S OWN INK IS CENTRED IN THE BOX, which is the Food card's rule
    // for exactly this shape and what the brief asks for in its own words:
    // measure the letterforms, do not trust the line box. An all-caps label
    // inks its cap height and nothing more, where the face's own band
    // reserves room for ascenders and descenders it has none of -- built from
    // the band, `THE ANSWER` would sit 5px high in its box.
    const eyeBaselines = eyeLines.length
      ? [eyeRect.y + centreInk(eyeLines[0], eyeSt, eyeSt.size, CBQ_EYE_H)]
      : [];

    /* --- the photograph and the ground under it --- */
    // Both FIXED: the picture is what the composition is layered over, so it
    // must not move when the quote grows. The ground is everything below it.
    const well = { x: 0, y: 0, w: W, h: CBQ_GROUND_TOP };

    /* --- the ceiling, which is what stops the box --- */
    // The quote may eat upward into the photograph, but it must leave the
    // picture something to be: the box's top may not pass CBQ_CEIL, which is
    // the eyebrow's own height below the ground line, so the eyebrow itself
    // always has a photograph behind it rather than hanging in the air.
    const over = boxRect.y - CBQ_EYE_H < cbqCeil();
    const where = over ? 'quote' : null;

    /* --- the inset, and whether the stack has left it room --- */
    // THE COPY WINS, which is the rule the bubbles, the text card's band and
    // this card's own arrow all follow: a frame the quote has grown into is
    // HELD, never clipped, never drawn over the eyebrow and never shrunk
    // behind the writer's back. It is put down again by itself the moment
    // the copy leaves space, at the size it has.
    const wanted = cbqInsetRect(cbqInset);
    const area = wanted
      ? cbqInsetArea({ eyeRect, boxRect, well })
      : null;
    const inset = wanted ? cbqClampInset(wanted, area) : null;
    const insetHeld = !!wanted && !inset;

    const blocks = [
      { name: 'cbqEyebrow', el: EDIT.cbqEyebrow,
        lines: eyeText.trim() ? eyeLines : [], baselines: eyeBaselines,
        st: eyeSt, size: eyeSt.size, ink: 'body', inkHex: cbPreset().qEyebrow,
        visible: shown.cbqEyebrow, want: wantText(eyeText, eyeLines),
        flags: sliceFlags(eyeText, eyeFlags, eyeLines) },
      { name: 'cbqQuote', el: EDIT.cbqQuote,
        lines: quoteText.trim() ? quoteLines : [], baselines,
        st: quoteSt, size: quoteSt.size, ink: 'body', inkHex: MEME_INK,
        visible: true, want: wantText(quoteText, quoteLines),
        flags: sliceFlags(quoteText, quoteFlags, quoteLines) },
    ];

    return { style: 'cbquote', blocks, boxRect, eyeRect, well,
             inset, insetHeld, insetArea: area,
             overflow: !!where, overflowWhere: where, size: quoteSt.size,
             logoTop: CBQ_LOGO_Y, logoH: 0 };
  }

  // The highest the white box's top may reach. Below it the card stops being
  // a photograph with a quote under it and becomes a quote with a strip of
  // picture, which is the composition the ceiling protects.
  function cbqCeil() { return Math.round(CBQ_GROUND_TOP * 0.42); }

  // The quote's own bounded ladder. Same shape as the headline's -- the
  // largest size that fits, stepping down only when there is a real gain --
  // but the gain here is FITTING rather than evenness: a quote that does not
  // fit the ceiling takes the next size, and the first that fits wins. The
  // balanced breaks and the writer's own are cbBalanceHard()'s, unchanged.
  // HOW A QUOTE IS SET: greedily, and then the engine's own GATED editorial
  // pass. That is deliberately NOT the Title card's `cbBalance()`, and the
  // difference was measured off the references rather than argued.
  //
  // Greedy wrapping of the reference's own copy gives 955 / 1002 / 926 / 862
  // / **253** -- a one-word last line, exactly the widow the brief names.
  // The reference itself sets 936 / 987 / 845 / 703 / 441, which is the
  // greedy setting with one word pulled down: a widow fix, not a rebalance.
  // The full squared-slack DP gives 955 / 702 / 735 / 824 / 782, which is
  // more even than the design and reads mechanical.
  //
  // `polishLines()` is exactly that fix and it is already here: gated on a
  // genuine fault -- a one-word last line under 45% of the longest, or any
  // last line under 30% -- so it does nothing to copy that already sets
  // well. 253/1002 is 25%, so it fires on this case and stays out of the way
  // otherwise. A headline is one to four lines of display type in a box
  // fitted to it, where evenness IS the design; a quote is five lines of
  // running copy in a box of fixed width, where it is not.
  //
  // The writer's own breaks are split off FIRST and each piece is set on its
  // own, so a manual break is never moved -- `cbWrapHard()`'s shape, for its
  // reason.
  function cbqSetLines(text, st, size, flags) {
    const out = setLines(text, st, size, flags, st.boxW);
    return out.length ? out : [''];
  }

  function cbqQuoteLines(text, flags) {
    let last = null;
    for (const size of CBQ_SIZES) {
      // A COLUMN PER CANDIDATE SIZE. The mark's reach shrinks with the type,
      // so the pad that keeps its ink 31 inside the box at 76 is not the pad
      // that does it at 62 -- and the measure each candidate is wrapped in
      // has to be the measure it would be drawn in, or the sweep would accept
      // a size that does not fit.
      const sized = cbqQuoteBox(cbqLeadReach(text, CBQ_QUOTE, size, flags));
      sized.size = size;
      const lines = cbqSetLines(text, sized, size, flags);
      const band = faceBand(sized, size);
      const inkH = band.asc + band.desc + (lines.length - 1) * size * sized.leading;
      const top = CBQ_BOX_FOOT - Math.round(inkH + CBQ_PAD_TOP + CBQ_PAD_BOT);
      last = { size, lines, st: sized };
      if (top - CBQ_EYE_H >= cbqCeil()) return last;
    }
    // Nothing fits: keep the FLOOR's setting, which is the most copy the
    // card can show, and let the layout flag the overflow. Never silently
    // truncated -- the overlay keeps every character and the warning asks
    // for a shorter quote, which is this repository's standing answer.
    return last;
  }


  /* ---------- the DISCUSSION card ---------- */

  /* Commercial Break's THIRD card type, and the one that closes a carousel:
   * a statement in a white panel with a fixed call to action under it,
   * each over a coloured rectangle offset up and to the left.
   *
   * EVERY NUMBER IS MEASURED off the three supplied 1200x1500 references,
   * found by scanning each for runs of colour -- and the three are IDENTICAL
   * TO THE PIXEL on geometry, which is what says a preset here is colours
   * and a lockup and never a layout. The same finding the Quote card's own
   * three references gave.
   *
   *   | element        | measured (blue)              | what ships
   *   | main white box | x 91..1141, y 315..1226      | x 100..1100
   *   | main offset    | +47, +51                     | one constant, 30
   *   | CTA white box  | x 228..1101, y 1318..1429    | right edge 1100
   *   | CTA offset     | +21, +29                     | the same 30
   *   | main type      | Black, left, pitch 80        | 78, see below
   *   | CTA type       | cap 38                       | CBQ_EYEBROW itself
   *   | lockup ink     | x 95..402, y 84..143         | CB_LOGO_*, unmoved
   *
   * THE SKETCH'S OWN INCONSISTENCIES ARE THE ONES THE BRIEF ASKS TO CORRECT
   * and they are recorded rather than quietly fixed: the two white boxes'
   * right edges disagree (1141 against 1101), the two offsets disagree, and
   * the main box's vertical padding is 50 above against 66 below.
   */

  // THE GRID IS THE CARD'S OWN, so there is no new margin anywhere on it.
  // The main white box is the 1000px column every other card in this engine
  // sets copy in -- CB_PEN each side -- which is also the width the Title
  // card's photograph occupies, so the three card types share one edge in
  // one carousel. The reference's 91/1141 is sketch slop around it.
  const CBD_BOX_X = CB_PEN;                 // 100
  const CBD_BOX_W = W - CB_PEN * 2;         // 1000, right edge on 1100
  // THE OFFSET RECTANGLE IS THE WHITE BOX TRANSLATED UP AND LEFT, identical
  // in size, so it follows the box's dimensions for nothing and the two
  // offsets cannot drift apart -- there is one constant and no second place
  // for it to live. 30 is between the sketch's own two (about 48 behind the
  // main box, about 24 behind the call to action), chosen by request: 48
  // behind the 112px-tall CTA box would be nearly half its height.
  const CBD_OFFSET = 30;
  // Padding. HORIZONTAL is one number for both boxes, measured on the INK at
  // both ends: the sketch pads its main box 43 and its CTA box 47, so 45 is
  // the pair. VERTICAL is each box's own, because the two are different
  // scales -- the main box's is the sketch's own 50 made symmetric (it
  // measures 50 above and 66 below, which cannot both be right), and the
  // CTA's falls out of the fixed box height below.
  const CBD_PAD_X = 45;
  const CBD_PAD_Y = 50;
  // THE CALL TO ACTION'S BOX IS A FIXED HEIGHT because its type is a fixed
  // size: 112 is the sketch's own, which at CBQ_EYE_SIZE leaves 29 above and
  // below the face band. Its LINE's own ink is centred in it, which is the
  // Food card's rule and the one the Quote card's eyebrow already follows.
  const CBD_CTA_H = 112;
  // The card's own margin at the foot, so the outer margins agree: the
  // sketch leaves 71, which is read as slop against the 100 it keeps at the
  // sides. Nothing is drawn below this -- the CTA's rectangle is ABOVE its
  // box, never below.
  const CBD_CTA_FOOT = H - CB_PEN;          // 1400
  // The least air anything keeps off the lockup, and it is DERIVED rather
  // than chosen: the Title card's own coral box tops at CB_BOX_TOP 190
  // against a lockup whose ink ends at 146, so 44 is the clearance this
  // family already keeps. The same number is used under the main stack.
  const CBD_CLEAR = 44;

  // THE TYPE. The main block is Source Sans 3 Black at the TODAY templates'
  // own spacing, as every Commercial Break block is, and the call to action
  // is CBQ_EYEBROW ITSELF rather than a copy of its numbers -- the brief
  // asks for the Quote card's own eyebrow specification, so it is that
  // record and a later change to one changes both.
  //
  // THE SIZE WAS SOLVED, and the answer corrects the obvious reading. The
  // reference's line PITCH is exactly 80 over nine gaps, which at leading
  // 1.00 would be 80px type -- but fitting the six measured ink widths
  // against the real face gives a mean error of 1.8px at 78 against 19.0 at
  // 80, and the ink BAND heights (56, 57, 59 with no descender) sit nearer
  // 78's 58 than 80's 59.5. Two measurements of three say 78. The pitch is
  // explained without contradiction: Figma's AUTO line height for this face
  // is about 1.026em, which over 78px type is exactly the 80 measured.
  // So the reference is 78 on auto leading and the card sets 78 at the
  // engine's own 1.00 -- and 78 is already an approved Commercial Break
  // size, the floor of the Title card's own ladder.
  const CBD_HEAD = { family: SANS, weight: 900, size: CB_HEAD_SIZES[0],
                     leading: 1.00, tracking: 0.01, wordSpace: 0.210 };

  // THE LADDER IS `CB_HEAD_SIZES` ITSELF, whole and unmodified: 88 down to
  // 78. Not one number is invented, which the brief asks for twice -- 88 is
  // the Commercial Break maximum (the Title card's headline and its name),
  // the step of 2 is what both existing ladders use, and 78 is the floor the
  // references themselves establish. Short copy is set large and expressive;
  // long copy steps down to the references' own size and no further.
  const CBD_SIZES = CB_HEAD_SIZES;

  // The main block's style at one candidate size, with the column the
  // CONDITIONAL HANG asks for: `cbqLeadReach()` is already generic over
  // text, style, size and flags, so an opening quotation mark buys its own
  // room and copy without one reserves none at all and keeps the symmetric
  // box. Recomputed per candidate size, because the reach shrinks with the
  // type -- the rule the third governing rule in CLAUDE.md states.
  function cbdHeadBox(reach, size) {
    const lead = CBD_PAD_X + (reach || 0);
    return { ...CBD_HEAD, size, inkLeft: true,
             boxLeft: CBD_BOX_X + lead,
             boxW: CBD_BOX_W - lead - CBD_PAD_X };
  }
  // The call to action does not wrap: it grows its BOX to fit the line, and
  // the box is then placed by its RIGHT edge on the card's margin, which is
  // what makes "the two boxes' right edges align" true by construction
  // rather than by a check.
  //
  // So it is measured in one style and drawn in another, and they differ in
  // `boxLeft` alone: the measure cannot know where the box starts until the
  // box has been sized by that measure. Drawn in the measuring style the
  // line pens on the card's own margin and lands outside its box entirely,
  // which is exactly what the first render did.
  function cbdCtaBox(left) {
    return { ...CBQ_EYEBROW, inkLeft: true,
             boxLeft: left == null ? CBD_BOX_X + CBD_PAD_X : left,
             boxW: CBD_BOX_W - CBD_PAD_X * 2 };
  }

  // A DISCUSSION CARD IS TEXT ONLY and its two blocks are both charcoal on
  // white, so the layout is the two boxes and nothing else. The white box's
  // height is its content's, and the stack is CENTRED between the lockup and
  // the call to action, by request: a short statement gets equal air above
  // and below rather than a tall panel with a hole in it, and a long one
  // closes symmetrically onto the clearance at each end.
  function layoutCbDiscussion() {
    const headRich = blockRich(EDIT.cbdHead);
    const ctaRich = blockRich(EDIT.cbdCta);
    const headText = headRich.text;
    const ctaText = ctaRich.text;
    const headFlags = emFlags(headRich.flags);
    const ctaFlags = emFlags(ctaRich.flags);

    /* --- the call to action, anchored to the card's own bottom margin --- */
    const ctaSt = cbdCtaBox();
    const ctaLines = ctaText.trim()
      ? cbWrapHard(ctaText, ctaSt, ctaSt.size, ctaFlags)
      : placeholderLines(EDIT.cbdCta, ctaSt, ctaSt.size);
    // ONE LINE BY DEFAULT: the box fits the line it is given, and copy that
    // needs more room than the main box's width is refused rather than set
    // smaller -- the brief's own instruction, and the Title card's rule that
    // the answer to a long line is never a smaller face.
    const ctaInk = cbWidest(ctaLines, ctaSt, ctaSt.size,
                            ctaText.trim() ? ctaFlags : null, 0, true);
    const ctaW = Math.round(Math.min(CBD_BOX_W, ctaInk + CBD_PAD_X * 2));
    // IT WRAPS AND THE BOX GROWS WITH IT rather than losing the lines that
    // do not fit. The call to action is one line BY DEFAULT and the warning
    // asks for fewer words, but nothing this card draws is ever truncated --
    // so copy that needs two lines is set in two and the box is two lines
    // tall, which is the fault made visible instead of hidden.
    const ctaPitch = ctaSt.size * ctaSt.leading;
    const ctaH = Math.round(CBD_CTA_H + (ctaLines.length - 1) * ctaPitch);
    const ctaRect = { x: CBD_BOX_X + CBD_BOX_W - ctaW,
                      y: CBD_CTA_FOOT - ctaH, w: ctaW, h: ctaH };
    // Now the box is placed, the style that DRAWS it can be built: its
    // column is the box's own left edge plus the one horizontal pad, so the
    // line sits inside the box with the same air at both ends.
    const ctaDraw = cbdCtaBox(ctaRect.x + CBD_PAD_X);
    // The line's OWN ink centred in the box, not the face's band: an
    // all-caps or ascender-free label would otherwise sit low in it.
    // The FIRST line's own ink centred in the first line's own band, and the
    // rest at the ordinary pitch under it, so a one-line call to action is
    // centred in its box exactly as the references set it.
    const ctaTop = centreInk(ctaLines[0] || '', ctaDraw, ctaDraw.size, CBD_CTA_H)
                 + ctaRect.y;
    const ctaBases = ctaLines.map((_, i) => ctaTop + i * ctaPitch);
    const ctaOver = ctaLines.length > 1
      || ctaInk + CBD_PAD_X * 2 > CBD_BOX_W;

    /* --- the main block, swept and then centred --- */
    // The band the whole stack may occupy: under the lockup's protected
    // zone, above the call to action's own rectangle. The RECTANGLE is what
    // bounds it rather than the white box, because the rectangle is the
    // topmost thing the call to action draws.
    //
    // The top is `CB_BOX_TOP` ITSELF -- the y the Title card puts its own
    // first element on, which is the 44 this family keeps below a lockup
    // whose ink ends at 146. Reading the constant rather than recomputing it
    // from the artwork's height also means the band does not depend on an
    // image having loaded, which the first layout cannot assume.
    const bandTop = CB_BOX_TOP;
    const bandBot = ctaRect.y - CBD_OFFSET - CBD_CLEAR;
    const pick = headText.trim()
      ? cbdHeadLines(headText, headFlags, bandBot - bandTop)
      : null;
    const headSt = pick ? pick.st : cbdHeadBox(0, CBD_SIZES[0]);
    const headLines = pick ? pick.lines
      : placeholderLines(EDIT.cbdHead, headSt, headSt.size);

    const band = faceBand(headSt, headSt.size);
    const pitch = headSt.size * headSt.leading;
    const inkH = band.asc + band.desc + (headLines.length - 1) * pitch;
    const boxH = Math.round(inkH + CBD_PAD_Y * 2);
    // CENTRED, and the stack is the rectangle's top to the white box's foot
    // -- the rectangle rides 30 above, so it is what the top half of the
    // centring has to account for.
    const stackH = boxH + CBD_OFFSET;
    const stackTop = Math.round(bandTop + (bandBot - bandTop - stackH) / 2);
    const boxRect = { x: CBD_BOX_X, y: Math.max(bandTop + CBD_OFFSET, stackTop + CBD_OFFSET),
                      w: CBD_BOX_W, h: boxH };
    const baselines = [];
    for (let i = 0; i < headLines.length; i++) {
      baselines[i] = boxRect.y + CBD_PAD_Y + band.asc + i * pitch;
    }
    const over = boxH + CBD_OFFSET > bandBot - bandTop;

    const inks = cbInks();
    return {
      kind: 'cbdiscussion',
      boxRect, ctaRect,
      // The two rectangles, each its box translated up-left by the one
      // constant. Returned rather than derived at paint time, so the suite
      // and the renderer read the same numbers.
      boxBack: { x: boxRect.x - CBD_OFFSET, y: boxRect.y - CBD_OFFSET,
                 w: boxRect.w, h: boxRect.h },
      ctaBack: { x: ctaRect.x - CBD_OFFSET, y: ctaRect.y - CBD_OFFSET,
                 w: ctaRect.w, h: ctaRect.h },
      overflow: over, ctaOver,
      blocks: [
        { name: 'cbdHead', el: EDIT.cbdHead, lines: headLines, baselines,
          st: headSt, size: headSt.size, ink: 'body', inkHex: inks.cbdHead,
          visible: true, flags: sliceFlags(headText, headFlags, headLines),
          want: wantText(headText, headLines) },
        { name: 'cbdCta', el: EDIT.cbdCta, lines: ctaLines,
          baselines: ctaBases, st: ctaDraw, size: ctaDraw.size, ink: 'body',
          inkHex: inks.cbdCta, visible: true,
          flags: sliceFlags(ctaText, ctaFlags, ctaLines),
          want: wantText(ctaText, ctaLines) },
      ],
      logoTop: CB_LOGO_Y, logoH: 0,
    };
  }

  // THE SIZE RESPONDS TO THE AMOUNT OF COPY, and that is a DIFFERENT RULE
  // from "the largest size that fits" -- which is what this was first built
  // as, and it does not work here. The ladder spans 88 to 78, eleven per
  // cent, so a fit test can only ever move copy that is already within
  // eleven per cent of overflowing: a seven-line statement set at 88 fits
  // the band comfortably and would never step, where the brief asks for
  // short copy large, medium copy intermediate and long copy at the
  // references' own size. A fitting sweep cannot deliver that.
  //
  // So the step is read off the copy's OWN SETTING at the top size, which is
  // a rendered measurement rather than a character count -- the brief's
  // words -- and the rule is one line of arithmetic rather than a table of
  // thresholds: A STATEMENT OF ONE OR TWO LINES TAKES THE MAXIMUM, AND EVERY
  // TWO FURTHER LINES COST ONE STEP until the floor. So 1-2 lines set at 88,
  // 3-4 at 86, 5-6 at 84, 7-8 at 82, 9-10 at 80 and 11 or more at 78.
  //
  // THE TWO IS WHAT SPREADS THE LADDER OVER THE REAL RANGE, and it was
  // measured rather than picked: the references' own copy sets in twelve
  // lines at 88, so a step per line would reach the floor at seven and
  // spend the whole ladder on copy half the length of the design's own. A
  // step per two lines puts the references at the floor and the template's
  // own placeholder, seven lines at 88, in the middle at 82.
  const CBD_FULL_LINES = 2;
  const CBD_LINES_PER_STEP = 2;
  function cbdHeadLines(text, flags, room) {
    const top = CBD_SIZES[0];
    const topSt = cbdHeadBox(cbqLeadReach(text, CBD_HEAD, top, flags), top);
    const n = cbdSetLines(text, topSt, top, flags).length;
    const from = Math.min(CBD_SIZES.length - 1,
      Math.max(0, Math.ceil((n - CBD_FULL_LINES) / CBD_LINES_PER_STEP)));
    // FROM THAT SIZE DOWN, the first that also FITS the band. The two rules
    // are in that order on purpose: the expressive size is chosen first and
    // the band is a limit on it, never the other way round, so copy is never
    // set smaller than its length asks for.
    let last = null;
    for (let i = from; i < CBD_SIZES.length; i++) {
      const size = CBD_SIZES[i];
      const st = cbdHeadBox(cbqLeadReach(text, CBD_HEAD, size, flags), size);
      const lines = cbdSetLines(text, st, size, flags);
      const band = faceBand(st, size);
      const inkH = band.asc + band.desc + (lines.length - 1) * size * st.leading;
      last = { size, lines, st };
      if (Math.round(inkH + CBD_PAD_Y * 2) + CBD_OFFSET <= room) return last;
    }
    return last;
  }

  // GREEDY AND THEN POLISHED, which is the Quote card's choice and for its
  // reason: this is running editorial copy set left in a box of fixed width,
  // where a natural rag IS the design, rather than display type in a box
  // fitted to it. `polishLines()` is gated on a genuine fault, so it drives
  // out a one-word last line and does nothing to copy that already sets
  // well -- the brief's "automatic widow prevention" and "maintain a natural
  // rag rather than forcing every line to be the same width" in one pass.
  // The writer's own breaks are split off FIRST and each piece set on its
  // own, so a manual break is never moved.
  function cbdSetLines(text, st, size, flags) {
    const out = setLines(text, st, size, flags, st.boxW);
    return out.length ? out : [''];
  }

  // The plate: ground, the two rectangles, the two white boxes. Painted
  // before any type, and nothing else is drawn -- no gradient, no border,
  // no shadow, which the brief asks for in those words.
  function drawDiscussionPlate(l) {
    const p = cbPreset();
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = p.box;
    ctx.fillRect(l.boxBack.x, l.boxBack.y, l.boxBack.w, l.boxBack.h);
    ctx.fillRect(l.ctaBack.x, l.ctaBack.y, l.ctaBack.w, l.ctaBack.h);
    ctx.fillStyle = CB_WHITE;
    ctx.fillRect(l.boxRect.x, l.boxRect.y, l.boxRect.w, l.boxRect.h);
    ctx.fillRect(l.ctaRect.x, l.ctaRect.y, l.ctaRect.w, l.ctaRect.h);
  }

  // Two conditions make a headline "comfortable": at most three lines, and a
  // block that stays below the card's vertical centre. Take the largest size
  // in 65..90 that satisfies both. Shrinking fits more characters per line, so
  // longer copy needs a smaller size to reach three lines -- that is what makes
  // the size fall as the copy grows.
  //
  // Copy that cannot reach three lines even at 65px falls back to 65 rather
  // than to some larger size with more lines: that keeps the block compact and
  // is what the Figma reference itself is (four lines at 65px).
  function chooseLayout() {
    if (isCommercial()) return layoutCommercial();
    if (isCbQuote()) return layoutCbQuote();
    if (isCbDiscussion()) return layoutCbDiscussion();
    if (isMeme()) return chooseMemeLayout();
    if (isText()) return chooseTextLayout();
    if (isQuote()) return chooseQuoteLayout();
    const hs = headStyle();
    // A style pinned to one size is never resized: copy that will not fit
    // above the centre warns instead, which is the whole point of pinning it.
    const limit = placeLimit();
    // Polishing keeps the line count, so it cannot move the chosen size; the
    // winner is re-laid once with it on. If the polished block somehow stops
    // fitting, keep the greedy one rather than ship something clipped.
    const settle = (size, greedyLayout) => {
      if (!typeset) return greedyLayout;
      const p = layout(size, true);
      if (p.headLines.length !== greedyLayout.headLines.length) return greedyLayout;
      if (p.dekLines.length !== greedyLayout.dekLines.length) return greedyLayout;
      if (p.eyeLines.length !== greedyLayout.eyeLines.length) return greedyLayout;
      if (greedyLayout.rawTop >= limit && p.rawTop < limit) return greedyLayout;
      return p;
    };
    // THE COMPOSITION A SIZE ACTUALLY PRODUCES, measured rather than
    // guessed: the fault it still carries after the polish pass has had its
    // turn, and how short its worst interior line is as a share of its
    // longest. Both branches below read these, so there is one definition of
    // "is this setting any good" rather than two that drift.
    const faultAt = (l) => {
      const w = l.headLines.map((t) => measureLine(t, hs, l.size));
      return headFault(l.headLines, w);
    };
    const worstAt = (l) => {
      const w = l.headLines.map((t) => measureLine(t, hs, l.size));
      if (w.length < 3) return 1;
      const longest = Math.max(...w);
      if (!longest) return 1;
      return Math.min(...w.slice(0, -1).map((x) => x / longest));
    };
    if (hs.fixed) {
      const atFixed = settle(hs.fixed, layout(hs.fixed));
      // A fixed style holds its design size unless the composition at that
      // size is genuinely unsalvageable. At 100px "Transforming American"
      // measures 1130px against a 1000px measure, so some headlines have no
      // fault-free arrangement there at all; those step down, nothing else
      // does. Overflow is deliberately NOT a trigger: copy too long for the
      // area still warns at the design size rather than being shrunk.
      //
      // IT LOOKS TWICE, AND THE SECOND PASS IS NOT OPTIONAL. The first asks
      // for a size with no fault at all, short interior lines included --
      // the better answer, and the one the widened question is for. But a
      // headline can have no such size anywhere in a fifteen-point range,
      // and with only that pass the card fell back to the design size
      // carrying the very widow the walk exists to cure: measured, "A
      // Decision on the Downtown Redevelopment System" came out at 100 in
      // four lines with "System" alone on the last, where it used to step
      // down and set cleanly. So the second pass asks the ORIGINAL question
      // -- cure the widow, the short last line, the stranded word -- and
      // that is exactly the behaviour this branch has always had. Strictly
      // better in both directions: never worse than before, often better.
      if (typeset && hs.min && faultAt(atFixed)) {
        for (const test of [faultAt, (l) => {
          const w = l.headLines.map((t) => measureLine(t, hs, l.size));
          return lineFault(l.headLines, w);
        }]) {
          for (let size = hs.fixed - 1; size >= hs.min; size--) {
            const cand = settle(size, layout(size));
            if (!test(cand) && cand.rawTop >= limit) {
              return { ...cand, overflow: false, steppedDown: true };
            }
          }
        }
      }
      return { ...atFixed, overflow: atFixed.rawTop < limit };
    }
    for (let size = hs.max; size >= hs.min; size--) {
      const g = layout(size);
      if (g.headLines.length <= 3 && g.rawTop >= limit) {
        const at = settle(size, g);
        // A SMALLER SIZE MAY BUY A BETTER BREAK, and this is the only place
        // that decision is made: `polishLines()` keeps the line count, so
        // the sweep stays the one thing in this engine allowed to move the
        // size, and no baseline or gap can be disturbed from inside the
        // polish pass.
        //
        // IT IS GATED TWICE OVER, because the largest approved size is the
        // default answer and a step has to earn itself. The copy must still
        // carry a fault at `size` that the pass could not cure at that line
        // count; the smaller size must carry NONE; and it must lift the
        // worst interior line by `TYPESET.stepGain`. The first accepting
        // size wins, so the drop is always the smallest one that works.
        //
        // The measured example is the one this was built for: "This is your
        // headline text. Notice it kerns for you." sets at 90 as "This is
        // your headline / text. Notice / it kerns for you." -- a two-word
        // interior line at 56% with the full stop stranded inside it, and no
        // three-line arrangement at 90 fixes it. Six points down, at 84, it
        // is "This is your headline text. / Notice it kerns for you.": the
        // break lands on the writer's own full stop and the worst interior
        // goes 0.56 -> 1.00. Copy that is already balanced never reaches
        // this loop at all, which is what leaves the default card alone.
        if (!typeset) return { ...at, overflow: false };
        const before = worstAt(at);
        const broken = faultAt(at);
        // THE SECOND REASON TO LOOK, and the one the screenshot needed. The
        // pass can often cure a short interior line WITHIN the size it was
        // given -- here 90 goes from "text. Notice" at 0.56 to "text. Notice
        // it" at 0.66 -- which clears the fault above and leaves the full
        // stop stranded in the middle of a line all the same. A sentence the
        // copy could have broken on, and did not, is therefore a reason of
        // its own; it is simply a cheaper one, so it is bounded.
        const splitting = !broken && splitSentences(at.headLines) > 0;
        if (!broken && !splitting) return { ...at, overflow: false };
        const floor = splitting ? Math.max(hs.min, size - TYPESET.stepSpan) : hs.min;
        for (let step = size - 1; step >= floor; step--) {
          const sg = layout(step);
          if (sg.headLines.length > 3 || sg.rawTop < limit) continue;
          const cand = settle(step, sg);
          if (faultAt(cand)) continue;
          if (splitting) {
            // An editorial step has to actually land the breaks on the
            // sentences, and must never buy that with a worse rag.
            if (splitSentences(cand.headLines)) continue;
            if (!sentenceEnds(cand.headLines)) continue;
            if (worstAt(cand) < before) continue;
          } else if (worstAt(cand) - before < TYPESET.stepGain) continue;
          return { ...cand, overflow: false, steppedDown: true };
        }
        return { ...at, overflow: false };
      }
    }
    const floorG = layout(hs.min);
    const floor = settle(hs.min, floorG);
    return { ...floor, overflow: floor.rawTop < limit };
  }

  /* ---------- gradient ---------- */

  function gradientColour() {
    const base = GRAD_BASE;
    const t = gradNeutralise();
    const target = gradNeutral();
    // Rounded, as it always was, so below the pivot this returns the same
    // integers it returned before the deep end existed -- not merely close.
    return base.map((c, i) => Math.round(c + (target[i] - c) * t));
  }

  function drawGradient() {
    const [r, g, b] = gradientColour();
    // startY and H - startY are left exactly as they were for the bottom
    // case, down to the floating point: rewriting them as height * H is the
    // same number on paper and one ulp away in binary, which is enough to
    // move a rasterised edge. The top case mirrors those two values rather
    // than deriving its own.
    const startY = gradStart() * H;
    const band = H - startY;
    const top = gradSide() === 'top';
    // p = 0 is the transparent end, p = 1 the dense end at the card's edge.
    const gr = top ? ctx.createLinearGradient(0, band, 0, 0)
                   : ctx.createLinearGradient(0, startY, 0, H);
    // A few eased stops rather than one linear ramp, so the onset stays soft.
    const op = gradOpacity();
    const soft = gradSoftness();
    // A BRAND RAMP REACHES ITS COLOUR AND THEN HOLDS IT, which is a
    // different shape from the grey scrim and is measured rather than
    // guessed. On the Jenna & Sheinelle reference the ground is still flat
    // at y730, the pure swatch is reached by y1050 and the last 450px of
    // the card are that colour unbroken -- so the ramp occupies 0.42 of the
    // band and the rest is solid. Fitted over the seven sampled points, the
    // approach is p^0.6 (measured alphas 0.178 / 0.385 / 0.585 / 0.741 /
    // 0.844 / 0.933 / 1 against 0.187 / 0.409 / 0.558 / 0.687 / 0.800 /
    // 0.904 / 1), where this card's own 1.15 is slower at the onset and
    // would still be 30% short of the colour at the card's foot.
    // The stops are placed inside the ramp for the same reason: eight even
    // ones across the whole band would put only three in it.
    const stops = SWATCHES
      ? [0, 0.05, 0.11, 0.16, 0.21, 0.27, 0.32, 0.37, BRAND_RAMP, 1]
      : [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
    const alphaAt = SWATCHES
      ? (p) => Math.pow(Math.min(1, p / BRAND_RAMP), BRAND_SOFT) * op
      : (p) => Math.pow(p, soft) * op;
    stops.forEach((p) => {
      gr.addColorStop(p, `rgba(${r}, ${g}, ${b}, ${alphaAt(p)})`);
    });
    ctx.fillStyle = gr;
    if (top) ctx.fillRect(0, 0, W, band);
    else ctx.fillRect(0, startY, W, H - startY);
  }

  /* ---------- render ---------- */

  function drawLines(lines, baselines, st, size, colour, flags, clip, floorY) {
    // Still the only place card type is coloured; the colour now arrives as
    // an argument because the eyebrow may differ from the body. One
    // assignment, one caller per block, nothing to drift.
    ctx.fillStyle = colour;
    ctx.textBaseline = 'alphabetic';
    const left = alignLeft();
    const stop = clip == null ? lines.length : clip;
    // The lockup is never drawn over, whatever a layout asks for. The text
    // card's own guard keeps a 100px clearance above the mark and is applied
    // in its layout; this is the floor under every style, and it cannot
    // reach the composed cards -- the headline's dek sits 85.5px above the
    // lockup's top and the quote card's caption 50px above it, both clear of
    // their own descenders.
    // The lockup is never drawn over, whatever a layout asks for -- but WHERE
    // the lockup is is a layout's business now, so the floor arrives as an
    // argument. Every style that existed before the meme card passes none and
    // gets logoRect().y0, the expression this replaced.
    const floor = floorY == null ? logoRect().y0 : floorY;
    const descent = (() => {
      setStyle(st, size);
      return ctx.measureText('Hg').actualBoundingBoxDescent || size * 0.21;
    })();
    lines.forEach((line, i) => {
      if (i >= stop) return;
      if (baselines[i] + descent > floor) return;
      drawLine(line, baselines[i], st, size, left, flags && flags[i]);
    });
  }

  // The list's markers. Drawn PATHS, never glyphs or emoji -- the same rule
  // the Food card's stars follow, and for the same reason: a font renders
  // differently wherever the tool is opened, and a checkbox cannot be half
  // of anything without a second file. A number is the one marker that is
  // type, and it is the body's own face at the body's own weight, so it
  // cannot read louder than the line it belongs to.
  //
  // The COLOUR arrives as an argument, for the reason drawLines() takes one:
  // the card's type colour is decided in one place, and a marker is the ink
  // of the line it belongs to rather than a second thing to keep in step.
  function drawListMarks(l, colour) {
    if (!l.listRows || !l.listRows.length) return;
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    for (const row of l.listRows) {
      const s = row.size;
      if (row.kind === 'bullet') {
        const r = BULLET_D * s / 2;
        ctx.beginPath();
        ctx.arc(row.x + r, row.cy, r, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (row.kind === 'number') {
        setStyle(BODY, s);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(row.text, row.x, row.baseline);
        ctx.textAlign = 'center';
        continue;
      }
      const side = BOX_SIDE * s;
      const w = BOX_STROKE * s;
      const x = row.x;
      const y = row.cy - side / 2;
      ctx.lineWidth = w;
      ctx.lineJoin = 'miter';
      ctx.strokeRect(x + w / 2, y + w / 2, side - w, side - w);
      if (!row.checked) continue;
      // The tick, inside the box it belongs to: down to a third from the
      // left and back up, which is the shape a hand makes.
      ctx.lineWidth = TICK_STROKE * s;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x + side * 0.22, y + side * 0.52);
      ctx.lineTo(x + side * 0.42, y + side * 0.72);
      ctx.lineTo(x + side * 0.78, y + side * 0.28);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
    }
    ctx.lineWidth = 1;
  }

  // Each panel's photograph, clipped to its own rect. The clip is the ONE
  // piece of new drawing a panel needs: panelImageMetrics(), drawPanelImage()
  // and panBy() were already parameterised by a bbox, so the cover scale, the
  // zoom and the pan limits are the same arithmetic the full-bleed background
  // and the bubbles already use. And because the pan is clamped to the
  // overflow of THAT bbox, a photograph cannot leave its own panel by
  // construction rather than by a check that could be forgotten.
  function drawMemePanels() {
    ctx.fillStyle = CARD_BG;
    ctx.fillRect(0, 0, W, H);
    memeRects().forEach((r, i) => {
      const p = memePanels[i];
      if (!p || !p.img) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      drawPanelImage(p, { minX: r.x, maxX: r.x + r.w, minY: r.y, maxY: r.y + r.h });
      ctx.restore();
    });
  }

  // EVERY strip first, then every line of type. The strips OVERLAP where a
  // caption runs to more than one line -- 8px at the spec size, which is what
  // the reference measures -- so drawing a strip and its own line in turn
  // would paint the next strip over the last line's descenders.
  function drawMemeStrips(l) {
    if (!l.blocks) return;
    for (const b of l.blocks) {
      if (!b.strips || !b.strips.length) continue;
      ctx.fillStyle = b.boxHex;
      for (const r of b.strips) ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  }

  // EVERYTHING UNDER THE TYPE, in one pass and in the order it stacks: the
  // photograph in its well, the coral box over it, and the white headline
  // box over both. It runs where the meme strips run -- after the layout,
  // because the well's top is the coral box's bottom and that is only known
  // once the title has been set.
  function drawCommercialPlate(l) {
    if (cbPhoto && cbPhoto.img && l.well.h > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(l.well.x, l.well.y, l.well.w, l.well.h);
      ctx.clip();
      drawPanelImage(cbPhoto, { minX: l.well.x, maxX: l.well.x + l.well.w,
                                minY: l.well.y, maxY: l.well.y + l.well.h });
      ctx.restore();
    } else if (l.well.h > 0) {
      // An empty well reads as a place a photograph GOES rather than as a
      // hole in the card: the ground a shade down, with a dashed edge, which
      // is the Cover card's own answer for an empty tile. It is editing
      // chrome and never reaches an export -- see the guard below.
      // IT FOLLOWS THE GROUND, derived rather than listed: white at these
      // alphas is invisible on the Yellow preset, so the well would read as
      // nothing at all rather than as a place a photograph goes.
      // memeBoxInk() is the existing "whichever of charcoal and white reads
      // better on the fill the canvas actually paints", so a preset added
      // later is answered without touching this.
      if (!exporting) {
        const chrome = memeBoxInk(cbPreset().bg) === MEME_INK ? '54, 59, 67' : '255, 255, 255';
        ctx.fillStyle = `rgba(${chrome}, 0.08)`;
        ctx.fillRect(l.well.x, l.well.y, l.well.w, l.well.h);
        ctx.save();
        ctx.strokeStyle = `rgba(${chrome}, 0.45)`;
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 12]);
        ctx.strokeRect(l.well.x + 1.5, l.well.y + 1.5, l.well.w - 3, l.well.h - 3);
        ctx.restore();
      }
    }
    // The coloured box. Coral under the default preset, blue or yellow
    // under the other two -- the fill is the only thing that changes, never
    // the rect, which is why the identifier still says coral.
    ctx.fillStyle = cbPreset().box;
    ctx.fillRect(l.coralRect.x, l.coralRect.y, l.coralRect.w, l.coralRect.h);
    ctx.fillStyle = CB_WHITE;
    ctx.fillRect(l.headRect.x, l.headRect.y, l.headRect.w, l.headRect.h);
  }

  // THE QUOTE CARD'S PLATE, painted in the order the composition is layered:
  // the photograph across the top, the coloured ground under it, the inset
  // frame over the picture, then the white quote box and the eyebrow over
  // that. The eyebrow goes LAST of the two so its overlap reads, which is
  // the design's own detail.
  function drawQuotePlate(l) {
    // The ground first, so it covers the whole card and the photograph is
    // laid over its top. One fill rather than a band under the picture: a
    // seam between two fills of the same colour is a hairline nobody wants.
    ctx.fillStyle = cbPreset().bg;
    ctx.fillRect(0, 0, W, H);

    if (cbPhoto && cbPhoto.img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(l.well.x, l.well.y, l.well.w, l.well.h);
      ctx.clip();
      drawPanelImage(cbPhoto, { minX: l.well.x, maxX: l.well.x + l.well.w,
                                minY: l.well.y, maxY: l.well.y + l.well.h });
      ctx.restore();
    } else if (!exporting) {
      // Editing chrome, and it never reaches a file -- the Title card's own
      // guard, for its reason. It follows the GROUND rather than being
      // listed, so a preset added later is answered without touching this.
      const chrome = memeBoxInk(cbPreset().bg) === MEME_INK ? '54, 59, 67' : '255, 255, 255';
      ctx.fillStyle = `rgba(${chrome}, 0.08)`;
      ctx.fillRect(l.well.x, l.well.y, l.well.w, l.well.h);
      ctx.save();
      ctx.strokeStyle = `rgba(${chrome}, 0.45)`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 12]);
      ctx.strokeRect(l.well.x + 1.5, l.well.y + 1.5, l.well.w - 3, l.well.h - 3);
      ctx.restore();
    }
  }

  // THE FRAME IS FIXED AND THE POSITION IS THE WRITER'S, which is the other
  // way round from how this shipped. Its size never changes -- no slider, no
  // corner handles, no fit-on-arrival -- so the three colour treatments are
  // geometrically identical by construction rather than by a check. What the
  // writer sets is where it sits in the photograph, and `cbqInsetArea()` is
  // the whole of where that may be.
  function cbqInsetRect(rec) {
    if (!rec || !rec.img) return null;
    return { x: Math.round(rec.x == null ? CBQ_INSET_X : rec.x),
             y: Math.round(rec.y == null ? CBQ_INSET_TOP : rec.y),
             w: CBQ_INSET_W, h: CBQ_INSET_H };
  }

  // WHERE THE FRAME'S TOP-LEFT MAY GO, derived on every render so the quote
  // box growing upward recalculates it rather than leaving a stale rail.
  // The whole frame, border included, stays inside the Instagram grid's cut
  // line and off the card's edges; the floor is whatever the quote's stack
  // puts under it, and the photograph's own well, whichever is higher.
  //
  // The grid is read from the shared table rather than typed. The Carousel
  // Builder does not load that table -- `tests/safe-areas.js` asserts it --
  // so the reader falls back to the card's own edges there, which is wider
  // and never the shipping path: Commercial Break cards live on the
  // Franchises page, which does load it.
  function cbqInsetArea(l) {
    const grid = (window.SafeAreas && window.SafeAreas.visible)
      ? window.SafeAreas.visible('ig-grid', W, H) : { x0: 0, x1: W };
    const floorY = Math.min(cbqInsetFloor(l), l.well.y + l.well.h) - CBQ_INSET_H;
    return { x0: Math.ceil(grid.x0 + CBQ_INSET_EDGE),
             x1: Math.floor(grid.x1 - CBQ_INSET_EDGE - CBQ_INSET_W),
             y0: CBQ_INSET_EDGE,
             y1: Math.floor(floorY) };
  }

  // A POSITION THE WRITER CHOSE IS KEPT WHEREVER IT IS STILL LEGAL, and
  // moved the shortest distance when it is not -- the rescue the float
  // already does, which here is an exact clamp because the permitted region
  // is a rectangle. An area with no room at all holds the picture instead,
  // and the card says so.
  function cbqClampInset(rect, area) {
    if (!rect) return null;
    if (area.x1 < area.x0 || area.y1 < area.y0) return null;
    return { ...rect,
             x: clamp(rect.x, area.x0, area.x1),
             y: clamp(rect.y, area.y0, area.y1) };
  }

  // THE LOWEST ANYTHING MAY REACH, read off the stack the card actually
  // draws rather than written down as a number: the eyebrow when it is
  // shown, the white box when it is not. Both of those travel as the quote
  // grows, which is why this is a function of the layout and is read fresh
  // on every render.
  // The air is the BUBBLE's own clearance, because "keeps off the type"
  // should mean the same number everywhere in this engine.
  function cbqInsetFloor(l) {
    const top = shown.cbqEyebrow && l.eyeRect ? l.eyeRect.y : l.boxRect.y;
    return top - BUBBLE_CLEAR;
  }

  function drawQuoteInset(l) {
    const r = l.insetHeld ? null : l.inset;
    if (!r || !cbqInset || !cbqInset.img) return;
    // The border is the ground's own colour under every preset, which is
    // what the three references measure and one more thing the colour
    // selector changes without touching a coordinate.
    ctx.fillStyle = cbPreset().bg;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const inner = { x: r.x + CBQ_INSET_BORDER, y: r.y + CBQ_INSET_BORDER,
                    w: r.w - CBQ_INSET_BORDER * 2, h: r.h - CBQ_INSET_BORDER * 2 };
    ctx.save();
    ctx.beginPath();
    ctx.rect(inner.x, inner.y, inner.w, inner.h);
    ctx.clip();
    // CONTAIN, never cover: the frame is a fixed 322x485 and the artwork is
    // whatever shape it is, so the whole of it is shown and the letterbox
    // either side is simply more of the border -- which is exactly what the
    // references measure, 20 at the sides and 31 at the top and foot of a
    // 2:3 cover. A zoom crops deliberately, which is the writer's own
    // decision and the one thing Reset undoes.
    drawPanelImage({ ...cbqInset, contain: true },
                   { minX: inner.x, maxX: inner.x + inner.w,
                     minY: inner.y, maxY: inner.y + inner.h });
    ctx.restore();
  }

  // THE HIGHLIGHT, drawn as a pass BEFORE any type -- the meme strips' own
  // shape, and for the same reason: the bands are taller than the line pitch,
  // so two highlighted lines overlap and interleaving the passes would paint
  // the second band over the first line's descenders.
  //
  // ONE PASS FOR ALL THREE COMMERCIAL BREAK CARD TYPES. The numbers below
  // are the QUOTE card's reference, which is where they were measured and
  // where the device comes from; they are em factors off the block's own
  // size, so the Title card's headline and the Discussion card's two blocks
  // take the same proportions at their own sizes with nothing re-solved.
  //
  // MEASURED OFF THE REFERENCE, and solved against its own baselines rather
  // than against its ink. Its five quote lines ink at y 904..971, 980..1034,
  // 1055..1111, 1135..1201 and 1209..1265, which at the face's 0.744 ascent
  // and 0.211 descent puts the baselines on 961, 1037, 1113, 1189 and 1265 --
  // exactly the five this layout computes, which is what says the two cards
  // are the same composition. The yellow runs y 968..1048, so against its
  // line's baseline of 1037 it is the ascent plus 12.5px above and the SAME
  // 12.5 below: 56.5 + 25 is the 81 the reference measures, and the pad is
  // CBQ_MARK_PAD.
  //
  // Horizontally it runs x 191..809 where the marked words' own ink is
  // 201..803, so a pad of about 8 each side, which is CBQ_MARK_PAD_X.
  //
  // The band is the FACE's own rather than the run's, so a highlighted word
  // with no descender gets the same bar as one with -- otherwise two
  // highlights on one line would be different heights. Both pads are
  // derived from the size, which keeps that true at every step of the
  // ladder rather than stranding a fixed one under smaller type.
  const CBQ_MARK_PAD = 0.165;       // of the size, above the ascent and below
                                    // the baseline
  const CBQ_MARK_PAD_X = 0.105;     // of the size, each side of the advance
  function drawCbHighlights(l) {
    for (const b of l.blocks) {
      if (!b.flags || !b.lines.length) continue;
      // THE PASS IS GATED PER BLOCK, with the same predicate the button is,
      // and that is not belt and braces: RICH_TAG keeps <mark> on EVERY
      // block in the engine, so a paste carrying one into a TODAY headline
      // already sets EM_MARK flags today -- they go unpainted only because
      // this pass was never called there. Gating the pass is what keeps that
      // true now that it runs for the whole Commercial Break family, and it
      // is what stops a paste into the Title card's yellow title painting
      // yellow on yellow.
      if (!highlightable(b)) continue;
      const band = faceBand(b.st, b.size);
      const padY = b.size * CBQ_MARK_PAD;
      const padX = b.size * CBQ_MARK_PAD_X;
      ctx.fillStyle = CB_YELLOW;
      b.lines.forEach((line, i) => {
        const f = b.flags[i];
        if (!f || !f.some((x) => x & EM_MARK)) return;
        const baseline = b.baselines[i];
        if (baseline == null) return;
        // Where the line starts is the ONE expression drawLine() uses, so a
        // highlight cannot drift from the glyphs it sits behind.
        const left = alignLeft();
        const total = measureFlagged(line, f, b.st, b.size);
        const hang = hangShift(line, b.st, b.size, left, f);
        let x = (left ? boxLeft(b.st) : centreX(b.st) - total / 2) + hang;
        let i2 = 0;
        while (i2 < line.length) {
          const flag = f[i2] || 0;
          let j = i2 + 1;
          while (j < line.length && (f[j] || 0) === flag) j++;
          const run = line.slice(i2, j);
          const face = variants(b.st)[flag & EM_FACE];
          const w = measureLine(run, face, b.size);
          if (flag & EM_MARK) {
            // The run's OWN advance, so the yellow follows the words closely
            // rather than stretching across the box -- the brief's own point.
            // The pad is on the ADVANCE and never on the ink, the Food card's
            // own rule: an `a` and an `M` have different side bearings, and a
            // highlight that wrapped would otherwise start its two rects on
            // two different edges.
            //
            // THE BAND STOPS AT THE BASELINE, not under the descender, which
            // is measured rather than assumed: the reference's yellow runs
            // y968..1048 on a line whose baseline is 1037, so it carries the
            // pad above the ascent (12.5px at this size, which is where
            // CBQ_MARK_PAD comes from) and the SAME pad below the baseline,
            // and 56.5 + 25 is the 81 the reference measures. Including the
            // descender would make it 97 and drop the yellow a sixth of a
            // line into the copy below.
            // THE PAD IS ON THE RUN'S OWN INK, not on its advance, and this is
            // the one place in the engine that measures a box that way --
            // the eyebrow's label is the other, and for the same reason. A
            // highlight is a graphic fitted to letterforms rather than a box
            // that has to match a line's measure, so what the eye judges is
            // the white between the yellow and the first and last glyph.
            // Measured on the reference, the yellow runs x 191..809 where
            // the marked words ink 201..803 -- about 8 each side, which is
            // CBQ_MARK_PAD_X. Padded on the ADVANCE instead, the two gaps
            // differ by each end glyph's own side bearing, up to 6px apart.
            const lead = opticalLeft(run, face, b.size);
            const trail = opticalRight(run, face, b.size);
            ctx.fillRect(Math.round(x + lead - padX),
                         Math.round(baseline - band.asc - padY),
                         Math.round(w - lead - trail + padX * 2),
                         Math.round(band.asc + padY * 2));
          }
          x += w;
          i2 = j;
        }
      });
    }
  }

  // The white box and the eyebrow, drawn AFTER the inset so a frame dragged
  // low is covered by the quote rather than sitting on top of it -- which is
  // also what the guard rails make impossible, so this is the second answer
  // to the same question rather than the only one.
  function drawQuoteBoxes(l) {
    ctx.fillStyle = CB_WHITE;
    ctx.fillRect(l.boxRect.x, l.boxRect.y, l.boxRect.w, l.boxRect.h);
    if (l.eyeRect && l.blocks.some((b) => b.name === 'cbqEyebrow' && b.visible)) {
      ctx.fillStyle = cbPreset().box;
      ctx.fillRect(l.eyeRect.x, l.eyeRect.y, l.eyeRect.w, l.eyeRect.h);
    }
  }

  // The arrow, drawn as a PATH after the headline's last line -- a font
  // renders differently wherever the tool is opened, and U+2192 is not in
  // the committed subset at all. A shaft and two strokes, mitred like the
  // Food card's star rather than stroked round, so it reads as type.
  function drawCommercialArrow(l) {
    if (!l.arrow || !l.arrowBaseline) return;
    const st = l.blocks.find((b) => b.name === 'cbHead').st;
    const size = st.size;
    const lastW = measureFlagged(l.arrowLast, null, st, size);
    const left = alignLeft() || true;                 // this card is left-set
    const x0 = st.boxLeft + lastW + cbArrowGap(size);
    const w = cbArrowW(size);
    // Sat on the cap's optical centre rather than the baseline, which is
    // where the examples put it.
    const y = l.arrowBaseline - size * 0.24;
    const head = size * 0.20;
    ctx.save();
    ctx.strokeStyle = MEME_INK;
    ctx.lineWidth = size * 0.085;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + w, y);
    ctx.moveTo(x0 + w - head, y - head);
    ctx.lineTo(x0 + w, y);
    ctx.lineTo(x0 + w - head, y + head);
    ctx.stroke();
    ctx.restore();
    void left;
  }

  // The one place a file's pixels are read, so the one place the chrome is
  // taken off. Rendering back afterwards is what leaves the writer looking
  // at the card they were editing.
  function exportData() {
    exporting = true;
    render();
    const url = canvas.toDataURL('image/jpeg', EXPORT_Q);
    exporting = false;
    render();
    return url;
  }

  function render() {
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f0f2f5';
    ctx.fillRect(0, 0, W, H);

    if (isCommercial()) {
      // The flat ground only. Everything else this card draws depends on
      // where the type landed, so it waits for the layout.
      ctx.fillStyle = cbPreset().bg;
      ctx.fillRect(0, 0, W, H);
    } else if (isMeme()) {
      drawMemePanels();
    } else if (bgOn()) {
      // A SUPPLIED BACKGROUND, drawn 1:1. The file is the card's own
      // 1200x1500, so there is no scale factor to get wrong and no aspect to
      // letterbox: the artwork keeps exactly the appearance it was approved
      // with. It takes PRECEDENCE over a photograph rather than replacing it
      // -- `photo` and its crop stay in state untouched, so switching back
      // and forth costs the writer nothing, which is what the brief asks for.
      // The flat ground goes down first, so a frame drawn before the file has
      // arrived is the card's own colour rather than whatever was there.
      // A COLOUR record IS that fill and there is no file behind it, which is
      // the whole of what a flat brand ground costs here: `hex` where a file
      // record evaluates `CARD_BG`, the literal this line always had.
      ctx.fillStyle = bgRec().hex || CARD_BG;
      ctx.fillRect(0, 0, W, H);
      if (bgReady() && bgImg()) ctx.drawImage(bgImg(), 0, 0, W, H);
    } else if (isText()) {
      ctx.fillStyle = CARD_BG;
      ctx.fillRect(0, 0, W, H);
    } else if (photo && photo.img) {
      drawPanelImage(photo, getPanelRect());
    } else {
      ctx.fillStyle = CARD_BG;
      ctx.fillRect(0, 0, W, H);
    }

    if (gradientOn()) drawGradient();

    // The supporting image sits ON the background and UNDER the type -- but
    // the two can never meet, because the type is laid out in an area the
    // frame is excluded from. It is drawn after the gradient so the scrim,
    // which exists to make type readable over a full-bleed photograph, does
    // not darken a contained one.
    // The FLOAT is painted here, before the font gate, so a photograph never
    // waits on a font load. A text card's is painted once its copy has been
    // laid out, because in flow the rect comes OUT of the layout.
    if (!isText() && !isMeme()) drawCardImage();

    // Above the background and the gradient, below all type and the lockup.
    // Drawn before the font gate so a bubble never waits on a font load, and
    // under the text so that the one degenerate case -- copy so long that no
    // legal bubble position is left -- keeps the headline readable instead of
    // running a white ring through it. With both slots empty this is two null
    // checks: no pixel and no canvas state is touched.
    drawBubbles();

    if (!fontsReady) return;
    const l = chooseLayout();
    lastLayout = l;
    // Text wins. If the copy has grown into a bubble, slide the bubble to the
    // nearest legal centre and say so. The bubbles for this frame are already
    // painted, so a rescue repaints from scratch; the flag stops that
    // recursing, and it only ever happens on the frame a collision appears.
    if (!rescuing && rescueBubbles(l)) {
      rescuing = true;
      render();
      rescuing = false;
      return;
    }
    // And the same for a floating frame the moved type has run into.
    if (!rescuing && rescueImage(l)) {
      rescuing = true;
      render();
      rescuing = false;
      return;
    }
    // In flow the frame's rect is an output of the layout, so a text card's
    // photograph is drawn here -- still under the type, which it can never
    // meet, because the copy was laid out around a band.
    if (isText()) drawCardImage();
    // The white strips go down in one pass before any type does.
    if (isMeme()) drawMemeStrips(l);
    if (isCommercial()) drawCommercialPlate(l);
    // The Quote card's plate is in TWO passes with the inset between them:
    // the picture and the ground first, then the frame, then the boxes, so a
    // frame can never be painted over the quote.
    if (isCbQuote()) {
      drawQuotePlate(l); drawQuoteInset(l); drawQuoteBoxes(l);
    }
    // The Discussion card is ONE pass: ground, the two offset rectangles,
    // the two white boxes. It carries no photograph at all, so there is
    // nothing to paint between them.
    if (isCbDiscussion()) drawDiscussionPlate(l);
    // THE HIGHLIGHT IS ONE PASS FOR THE WHOLE FAMILY, after every plate and
    // before any type. It was called twice, inside the Quote card's branch
    // and the Discussion card's, and the Title card -- which has a charcoal
    // headline of its own -- got none. Here it serves all three, and the
    // position is the one those two calls already had: nothing is drawn
    // between them and the note below, so the two cards are unmoved to the
    // byte. It has to precede the type for the reason the meme strips do:
    // a band is taller than the pitch, so two highlighted lines overlap and
    // interleaving the passes would paint the second band over the first
    // line's descenders.
    if (isCbCard()) drawCbHighlights(l);
    // READ THE BACKDROP AFTER EVERYTHING UNDER THE TYPE AND BEFORE THE TYPE,
    // which is one line further down than it used to sit and is a fix. The
    // headline card paints its photograph and scrim before this point, so
    // the old position worked there; a Commercial Break card paints its own
    // plate AFTER it, so the quote was being judged against whatever was on
    // the canvas from the frame before. Measured, the eyebrow came back at
    // 1.2:1 against its true 2.7. The strips, the plate and the highlight
    // are all backdrop -- the type is what must not be in the sample, or
    // the check would be measuring the type against itself.
    // THE TYPE AND THE LOCKUP BOTH JUDGE THEMSELVES HERE, at the same moment
    // and for the same reason -- the backdrop is on the canvas and the type
    // is not. Both are drawn below, in this same pass, so each decision
    // reaches the pixels without a second render and the preview can never
    // differ from the file. There is no feedback loop to settle: nothing
    // behind either depends on either.
    // THE INK GOES FIRST, because `syncInkNote()` reports the ratios of the
    // colour that is about to be drawn and the lockup's own sample is taken
    // from a canvas the type is still absent from.
    judgeInk(l);
    syncInkNote(l);
    judgeLogo(l);
    // With no Auto control on either row, the swatches and the chips are the
    // only thing that can say which colour is live, so both are marked from
    // what was just resolved.
    syncInkRows();
    syncInkVars();
    syncLogoRow();
    // One loop, in the layout's own order. The eyebrow is the only block that
    // can carry a colour of its own, and it still resolves at paint time; a
    // meme caption is charcoal on its strip whatever the card's own ink is.
    for (const b of l.blocks) {
      const colour = b.inkHex ? b.inkHex
                   : b.ink === 'meme' ? MEME_INK
                   : b.ink === 'eyebrow' ? eyebrowResolved() : inkResolved();
      drawLines(b.lines, b.baselines, b.st, b.size, colour, b.flags, b.clip, l.textFloor);
    }
    drawListMarks(l, inkResolved());
    if (isCommercial()) drawCommercialArrow(l);
    // Leave no spacing set on the context for whatever draws next.
    if (CAP.letterSpacing) ctx.letterSpacing = '0px';
    if ('wordSpacing' in ctx) ctx.wordSpacing = '0px';

    if (isCbCard()) {
      // ITS OWN MARK, painted LAST so a box can never be drawn over it.
      // The Title card puts it top-left on the card's margin and the Quote
      // card bottom-left; the X and the WIDTH are the same for both, which
      // is what puts the visible artwork on one left edge across the two
      // card types in a carousel -- the brief's own requirement, and what
      // the references themselves do not do (they ink at 87 and 110).
      const mark = cbLogoImgs[cbPreset().key];
      if (mark && mark.complete && mark.naturalWidth) {
        const h = Math.round(CB_LOGO_W * mark.height / mark.width);
        ctx.drawImage(mark, CB_LOGO_X, isCbQuote() ? CBQ_LOGO_Y : CB_LOGO_Y,
                      CB_LOGO_W, h);
      }
    } else if (logoImgOf().complete && logoImgOf().naturalWidth) {
      // WHERE THE MARK IS PAINTED, which is not where the type was composed
      // against. `l.logoTop` is the reserved box every layout anchors its
      // bottom-anchored stack to; drawing from it was right while the mark
      // always sat there, and a brand that moves the mark must move only
      // the drawing. Reading logoDrawTop() here and not in the builders is
      // what keeps that true -- measured, threading it through them put the
      // quote card's whole stack above the top edge of the canvas.
      // The meme card is the exception and says so by setting `logoX`: it
      // derives its own side from where the captions landed, so it has
      // already decided and `l.logoTop` is its answer.
      const box = logoMarkRect(l);
      ctx.drawImage(logoImgOf(), box.x0, box.y0, LOGO_WIDTH, l.logoH);
    }

    // A photograph held because nothing would fit lands by itself the moment
    // the copy leaves room for it.
    if (!rescuing && tryPlace()) { rescuing = true; render(); rescuing = false; return; }

    drawDragHighlight();
    // The panel rect takes no pointer any more, so the CANVAS carries the
    // cursor that says a photograph can be picked up.
    const want = isMeme() ? (memePanels.some((p) => p && p.img) ? 'grab' : 'default') : '';
    if (canvas.style.cursor !== want) canvas.style.cursor = want;
    syncEditables(l);
    syncBubbleLayer();
    // One hook, for whatever hosts this card. The Carousel Builder uses it to
    // refresh the selected card's thumbnail when the card actually repaints,
    // rather than polling for changes it cannot see.
    if (typeof window.__cardRendered === 'function') window.__cardRendered();
    // The marks are positioned from the overlay's own glyph rects, so they
    // have to be redrawn whenever the type is relaid.
    if (window.proofreadUI) window.proofreadUI.repaintAll();
    syncEmphasisRow();
    reportSize(l);
    if (guardedStyle() && !l.overflow) rememberText();
  }

  // Text wins on reflow: any bubble the copy has grown into slides the
  // shortest distance to a legal centre. Returns true when something moved,
  // which means the frame has to be painted again.
  function rescueBubbles(l) {
    // Nothing to rescue, and nothing to measure: with no bubbles this costs
    // one array check per render rather than a full pass over every line.
    if (!bubbles[0] && !bubbles[1]) return false;
    const ko = keepOut(l);
    const notes = [];
    let moved = false;
    bubbles.forEach((b, i) => {
      if (!b) return;
      if (bubbleLegal(i, b.cx, b.cy, ko)) return;
      const p = nearestClear(i, b.cx, b.cy, ko);
      if (p) {
        b.cx = p.cx; b.cy = p.cy;
        moved = true;
        notes.push(`Bubble ${i + 1} moved clear of the text.`);
      } else {
        notes.push(`Bubble ${i + 1} has nowhere clear to go — shorten the copy or remove it.`);
      }
    });
    bubbleNote.textContent = notes.join(' ');
    return moved;
  }

  // The float's counterpart of rescueBubbles(): the type has moved and the
  // frame has not. A frame STILL CLEAR of the copy is left exactly where the
  // writer put it -- a deliberate position is not overridden for tidiness.
  // One the copy has grown into is pushed the shortest distance to a legal
  // spot, then looked for in the room above or below the type, and HELD when
  // there is none. Everything here is a function that already placed a frame
  // on upload; the only thing that was missing was calling them again.
  function rescueImage(l) {
    if (isText()) return false;
    let moved = false;
    // The PHOTOGRAPH first and the screenshot second, which is the tie-break
    // when both are illegal: the same shape as bubbles-before-pictures in
    // render(), so the order a conflict is settled in is written down once
    // rather than falling out of whichever happened to be checked first.
    for (const el of liveInsets()) {
      if (!el.placed) continue;
      // Built from `l` rather than lastLayout: the two are the same object
      // at this point in the render and this one stays right if the call
      // ever moves.
      const ko = imageKeepOut(el, l);
      // The anchor is not optional, so it is taken BEFORE legality is
      // judged: that is what re-places the picture the moment Align
      // changes, in the same render, with its size, crop and zoom
      // untouched.
      const ax = insetAnchorX(el.w);
      if (Math.abs(el.x - ax) > 0.01) { el.x = ax; moved = true; }
      if (imageLegal(frameAt(ax, el.y, el.w, el.h), ko)) continue;
      const spot = placeFrame(ax, el.y, el.w, el.h, ko) || findSpot(el.w, el.h, ko);
      if (spot) { el.x = spot.x; el.y = spot.y; moved = true; continue; }
      el.placed = false;
      syncImageControls();
      moved = true;
    }
    return moved;
  }

  /* ---------- bubble chrome (SVG, never exported) ---------- */

  // One hit circle per live bubble, plus dashed keep-out outlines while a
  // drag is in progress. Everything here is DOM, so it cannot reach
  // toDataURL: the export needs no flag and the download handler needs no
  // change at all.
  // The guides are inert, so they are rebuilt freely. The hit circles are
  // NOT: a circle is created once per bubble and then only has its
  // attributes updated. Replacing it on every render would drop keyboard
  // focus between two arrow presses and tear up the pointer capture holding
  // a drag together -- both of which it did, until this was split.
  const guideGroup = document.createElementNS(SVGNS, 'g');
  const hitNodes = [null, null];

  function makeHit(i) {
    const c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('r', String(BUBBLE_R));
    c.setAttribute('tabindex', '0');
    c.setAttribute('role', 'button');
    c.setAttribute('aria-label',
      `Bubble ${i + 1}. Drag to move, press Enter to adjust the photo inside, Delete to remove.`);
    c.addEventListener('pointerdown', (e) => onBubbleDown(i, e));
    c.addEventListener('pointermove', onBubbleMove);
    c.addEventListener('pointerup', onBubbleUp);
    c.addEventListener('pointercancel', onBubbleUp);
    c.addEventListener('dblclick', (e) => { e.preventDefault(); setAdjust(true); render(); });
    c.addEventListener('wheel', (e) => onBubbleWheel(i, e), { passive: false });
    c.addEventListener('keydown', (e) => onBubbleKey(i, e));
    c.addEventListener('dragover', (e) => {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      c.classList.add('is-sel');
    });
    c.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation();
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadBubbleFile(i, f);
    });
    return c;
  }

  function guideRect(r, cls) {
    const g = document.createElementNS(SVGNS, 'rect');
    g.setAttribute('class', cls);
    g.setAttribute('x', String(r.x0));
    g.setAttribute('y', String(r.y0));
    g.setAttribute('width', String(r.x1 - r.x0));
    g.setAttribute('height', String(r.y1 - r.y0));
    g.setAttribute('rx', String(BUBBLE_CLEAR));
    return g;
  }

  // THE QUOTE CARD'S FRAME, in the overlay beside the bubbles' circles and
  // the other frames' rects -- hit-testing belongs to the overlay, not to
  // the order things were painted in, which is what keeps the frame
  // reachable however the card is drawn. It stands down while the colour
  // dropper is armed, the trap the bubbles and the checkboxes both record.
  // A GROUP WITH A RECT INSIDE IT, which is `makeImageHit()`'s own shape and
  // is NOT a detail. Every rule the stylesheet writes for this chrome is a
  // DESCENDANT selector -- `.image-hit-rect { fill: transparent }`,
  // `.image-hit.is-sel .image-hit-rect`, `.image-hit.is-blocked
  // .image-hit-rect` -- so a bare `<rect>` carrying `.image-hit` matched none
  // of them. SVG's default fill is BLACK, and measured, the frame's hit node
  // computed `rgb(0, 0, 0)` and painted a solid black rectangle over the
  // photograph the moment one was added. The selection ring and the blocked
  // dashes never appeared either, which is the same fault from the other end.
  //
  // IT NEVER REACHED A FILE, and that is exactly why the suite passed over
  // it: the overlay is SVG ABOVE the canvas, the export reads the canvas, and
  // every assertion here is a canvas-pixel read. `tests/card-quote-cb.js`
  // reads the computed fill now, which is the only thing that could have
  // caught it.
  let cbqHit = null;        // the <g> that carries the state classes
  let cbqHitRect = null;    // the rect inside it, which is what is hit
  function syncCbqLayer() {
    const l = lastLayout;
    const show = isCbQuote() && l && l.inset && !l.insetHeld;
    if (!show) {
      if (cbqHit) { cbqHit.remove(); cbqHit = null; cbqHitRect = null; }
      return;
    }
    if (!cbqHit) {
      cbqHit = document.createElementNS(SVGNS, 'g');
      cbqHitRect = document.createElementNS(SVGNS, 'rect');
      cbqHitRect.setAttribute('class', 'image-hit-rect');
      cbqHit.appendChild(cbqHitRect);
      cbqHit.addEventListener('pointerdown', onCbqDown);
      cbqHit.addEventListener('pointermove', onCbqMove);
      cbqHit.addEventListener('pointerup', onCbqUp);
      cbqHit.addEventListener('pointercancel', onCbqUp);
      bubbleLayer.appendChild(cbqHit);
    }
    const cls = 'image-hit is-photo'
      + (cbqSel ? (cbqAdj ? ' is-adj' : ' is-sel') : '')
      + (cbqDrag && cbqDrag.blocked ? ' is-blocked' : '');
    if (cbqHit.getAttribute('class') !== cls) cbqHit.setAttribute('class', cls);
    cbqHitRect.setAttribute('x', String(l.inset.x));
    cbqHitRect.setAttribute('y', String(l.inset.y));
    cbqHitRect.setAttribute('width', String(l.inset.w));
    cbqHitRect.setAttribute('height', String(l.inset.h));
  }

  // ONE DRAG, TWO MEANINGS, and which one is live is said on screen: the
  // frame moves while it is merely selected, and the picture moves inside it
  // once a second click has put the frame in adjust mode. That is the
  // bubble's own gesture and the Adjust toggle beside it is the label.
  function onCbqDown(e) {
    if (!cbqInset || !cbqInset.img || !lastLayout || !lastLayout.inset) return;
    e.preventDefault();
    e.stopPropagation();
    const p = clientToCanvas(e.clientX, e.clientY);
    const r = lastLayout.inset;
    cbqDrag = { x0: p.x, y0: p.y, fx: r.x, fy: r.y,
                panX: cbqInset.panX, panY: cbqInset.panY,
                pan: cbqAdj || e.shiftKey, wasSelected: cbqSel, moved: false,
                area: cbqInsetArea(lastLayout), blocked: false };
    cbqSel = true;
    syncCbqControls();
    try { cbqHit.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    render();
  }

  function onCbqMove(e) {
    if (!cbqDrag || !cbqInset) return;
    const p = clientToCanvas(e.clientX, e.clientY);
    const dx = p.x - cbqDrag.x0;
    const dy = p.y - cbqDrag.y0;
    if (!cbqDrag.moved && Math.hypot(dx, dy) < 3) return;
    cbqDrag.moved = true;
    if (cbqDrag.pan) {
      const r = lastLayout.inset;
      const b = CBQ_INSET_BORDER;
      panBy(cbqInset, { minX: r.x + b, maxX: r.x + r.w - b,
                        minY: r.y + b, maxY: r.y + r.h - b },
            dx, dy, cbqDrag.panX, cbqDrag.panY);
      render();
      return;
    }
    const a = cbqDrag.area;
    const nx = clamp(cbqDrag.fx + dx, a.x0, a.x1);
    const ny = clamp(cbqDrag.fy + dy, a.y0, a.y1);
    // The rails are a rectangle, so a blocked drag is a clamped one: the
    // frame follows the hand as far as it legally can and says so rather
    // than refusing to move at all.
    cbqDrag.blocked = nx !== cbqDrag.fx + dx || ny !== cbqDrag.fy + dy;
    cbqInset.x = nx;
    cbqInset.y = ny;
    render();
  }

  function onCbqUp(e) {
    if (!cbqDrag) return;
    try { cbqHit.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    // A SECOND CLICK on a frame already selected is what turns the picture
    // loose inside it -- one gesture, two meanings, exactly as a bubble.
    if (!cbqDrag.moved && cbqDrag.wasSelected) cbqAdj = !cbqAdj;
    cbqDrag = null;
    syncCbqControls();
    render();
  }

  function cbqDeselect() {
    if (!cbqSel && !cbqAdj) return;
    cbqSel = false;
    cbqAdj = false;
    syncCbqControls();
    render();
  }

  function syncBubbleLayer() {
    syncImageLayer();
    syncCbqLayer();
    syncCheckLayer();
    syncMemeLayer();
    if (guideGroup.parentNode !== bubbleLayer) bubbleLayer.appendChild(guideGroup);
    guideGroup.textContent = '';
    if (bubbleDrag) {
      for (const r of bubbleDrag.keepout.text.concat([bubbleDrag.keepout.logo])) {
        guideGroup.appendChild(guideRect({
          x0: r.x0 - BUBBLE_CLEAR, y0: r.y0 - BUBBLE_CLEAR,
          x1: r.x1 + BUBBLE_CLEAR, y1: r.y1 + BUBBLE_CLEAR,
        }, 'bubble-guide'));
      }
      guideGroup.appendChild(guideRect({
        x0: BUBBLE_EDGE, y0: BUBBLE_EDGE, x1: W - BUBBLE_EDGE, y1: H - BUBBLE_EDGE,
      }, 'bubble-guide is-edge'));
    }
    // One rule across the measure, on the boundary the picture would land
    // on: the whole of the insertion feedback, and inert DOM like every
    // other guide, so it cannot reach the export.
    if (flowDrag()) {
      const y = imageDrag.slots[imageDrag.slot == null ? imageDrag.at0 : imageDrag.slot];
      const ln = document.createElementNS(SVGNS, 'line');
      ln.setAttribute('class', 'flow-guide');
      ln.setAttribute('x1', String(boxLeft(BODY)));
      ln.setAttribute('x2', String(boxLeft(BODY) + BOX_W));
      ln.setAttribute('y1', String(y));
      ln.setAttribute('y2', String(y));
      guideGroup.appendChild(ln);
    }
    bubbles.forEach((b, i) => {
      if (!b) {
        if (hitNodes[i]) { hitNodes[i].remove(); hitNodes[i] = null; }
        return;
      }
      if (!hitNodes[i]) { hitNodes[i] = makeHit(i); bubbleLayer.appendChild(hitNodes[i]); }
      const c = hitNodes[i];
      let cls = 'bubble-hit';
      if (selected === i) cls += adjusting ? ' is-adj' : ' is-sel';
      if (bubbleDrag && bubbleDrag.i === i && bubbleDrag.blocked) cls += ' is-blocked';
      if (c.getAttribute('class') !== cls) c.setAttribute('class', cls);
      if (c.getAttribute('cx') !== String(b.cx)) c.setAttribute('cx', String(b.cx));
      if (c.getAttribute('cy') !== String(b.cy)) c.setAttribute('cy', String(b.cy));
    });
  }

  // The checkboxes' hit targets, one per checked-or-not item. They are in
  // the OVERLAY beside the bubbles' circles and the frames' rects, because
  // hit-testing belongs to the overlay rather than to the order things were
  // painted in. (They also used to stand down while the eyedropper was
  // armed; that control is gone, and with it the one thing that could take
  // the pointer away from them.) This is
  // the trap both of those document. Nothing here can steal a click from
  // the copy: the marker column is outside the editable's own box, which
  // now starts at the text.
  const checkGroup = document.createElementNS(SVGNS, 'g');
  checkGroup.setAttribute('class', 'check-layer');
  function syncCheckLayer() {
    if (checkGroup.parentNode !== bubbleLayer) bubbleLayer.appendChild(checkGroup);
    const rows = (lastLayout && lastLayout.listRows) || [];
    const boxes = rows.filter((r) => r.kind === 'check');
    while (checkGroup.childNodes.length > boxes.length) checkGroup.lastChild.remove();
    boxes.forEach((row, n) => {
      let r = checkGroup.childNodes[n];
      if (!r) {
        r = document.createElementNS(SVGNS, 'rect');
        r.setAttribute('class', 'check-hit');
        r.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleListItem(Number(r.dataset.item));
        });
        checkGroup.appendChild(r);
      }
      // The whole gutter slice for that line, which is a target a finger
      // can find and still nowhere near the words.
      r.dataset.item = String(row.i);
      r.setAttribute('x', String(BOX_LEFT));
      r.setAttribute('y', String(row.cy - row.size / 2));
      r.setAttribute('width', String(lastLayout.listIndent || BOX_SIDE * row.size));
      r.setAttribute('height', String(row.size));
    });
  }

  function select(i) {
    if (selected !== i) { selected = i; adjusting = false; }
    syncBubbleControls();
  }

  // The second editing mode, for whichever element is selected. It was a
  // BUBBLE's test alone, which is why the inset image's double-click never
  // did anything: adjust mode was reachable there only by holding Shift.
  function setAdjust(on) {
    const onBubble = selected >= 0 && !!bubbles[selected];
    const onInset = !!(insetSel && insets[insetSel]);
    adjusting = !!on && (onBubble || onInset);
    syncBubbleLayer();
    syncBubbleControls();
  }

  function onBubbleDown(i, e) {
    const b = bubbles[i];
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const wasSelected = selected === i;
    select(i);
    const p = clientToCanvas(e.clientX, e.clientY);
    bubbleDrag = {
      i, x0: p.x, y0: p.y, cx0: b.cx, cy0: b.cy,
      panX0: b.panX, panY0: b.panY, moved: false, blocked: false,
      wasSelected,
      pan: adjusting || e.shiftKey,
      keepout: keepOut(lastLayout),
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    render();
  }

  function onBubbleMove(e) {
    if (!bubbleDrag) return;
    const b = bubbles[bubbleDrag.i];
    if (!b) return;
    const p = clientToCanvas(e.clientX, e.clientY);
    const dx = p.x - bubbleDrag.x0;
    const dy = p.y - bubbleDrag.y0;
    if (!bubbleDrag.moved && Math.hypot(dx, dy) < 3) return;
    bubbleDrag.moved = true;
    if (bubbleDrag.pan) {
      panBy(b, bubbleBox(b), dx, dy, bubbleDrag.panX0, bubbleDrag.panY0);
    } else {
      const want = { cx: bubbleDrag.cx0 + dx, cy: bubbleDrag.cy0 + dy };
      placeBubble(bubbleDrag.i, want.cx, want.cy, bubbleDrag.keepout);
      bubbleDrag.blocked = Math.abs(b.cx - want.cx) > 0.5 || Math.abs(b.cy - want.cy) > 0.5;
    }
    render();
  }

  function onBubbleUp(e) {
    if (!bubbleDrag) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    const d = bubbleDrag;
    bubbleDrag = null;
    // A click rather than a drag: the second click on an already selected
    // bubble enters adjust mode, which is what makes this work on touch
    // where dblclick is unreliable.
    if (!d.moved && d.wasSelected) adjusting = !adjusting;
    render();
  }

  function onBubbleWheel(i, e) {
    // Only trapped in adjust mode: at 420px the page genuinely needs to
    // scroll, and swallowing the wheel over a 150px target would be hostile.
    if (!adjusting || selected !== i || !bubbles[i]) return;
    e.preventDefault();
    setBubbleZoom(i, bubbles[i].scaleMultiplier * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
  }

  function onBubbleKey(i, e) {
    const b = bubbles[i];
    if (!b) return;
    const step = e.shiftKey ? 10 : 1;
    const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (nudge) {
      e.preventDefault();
      select(i);
      if (adjusting) {
        panBy(b, bubbleBox(b), nudge[0] * step, nudge[1] * step, b.panX, b.panY);
      } else {
        placeBubble(i, b.cx + nudge[0] * step, b.cy + nudge[1] * step);
      }
      render();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); select(i); setAdjust(!adjusting); render(); return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault(); removeBubble(i); return;
    }
    if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault();
      setBubbleZoom(i, b.scaleMultiplier + (e.key === '-' ? -0.05 : 0.05));
    }
  }

  // Keeps the overlay's pixel grid locked to the canvas's displayed size.
  function syncScale() {
    const shownW = canvas.clientWidth || W;
    stage.style.setProperty('--card-scale', String(shownW / W));
  }

  function syncEditables(l) {
    syncScale();
    // A block that belongs to the other card style is not merely empty, it is
    // not on this card at all: hide its box or it would sit over the canvas
    // catching clicks meant for the type that IS drawn.
    for (const el of Object.values(EDIT)) {
      if (el && !l.blocks.some((b) => b.el === el)) el.hidden = true;
    }
    for (const b of l.blocks) placeEditable(b);
  }

  // The one shape every warning on this card takes: red, a glyph the screen
  // reader skips, and the detail in the title rather than in the line.
  function warnNote(text, title) {
    sizeNote.className = 'size-note is-warning';
    sizeNote.textContent = '';
    const icon = document.createElement('span');
    icon.className = 'warn-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '\u26a0';
    sizeNote.appendChild(icon);
    sizeNote.appendChild(document.createTextNode(text));
    if (title) sizeNote.title = title;
  }

  function reportSize(l) {
    sizeNote.removeAttribute('title');
    // In flow the picture is HELD when the copy leaves no room for a band.
    // Nothing is shrunk, clipped or rewritten to make room for it, so this
    // instruction is the whole of the answer -- and #sizeNote is a paragraph
    // of the PAGE, not of the card, so it can never reach the JPG.
    const held = l.held || [];
    if (held.length || imgRefused) {
      // A screenshot's own words, because what a writer can do about one is
      // different: it can be made narrower, where a photograph's shape is
      // the template's. With both held, or the photograph alone, the
      // sentence is the brief's, word for word.
      if (held.length === 1 && held[0] === 'social') {
        warnNote('The social comment does not fit. Resize it or shorten the copy.',
          'A screenshot is shown whole, never cropped, so it needs its full height. '
          + 'Drag a corner or use Width to make it narrower, or shorten the copy; '
          + 'the copy is never clipped or set below its approved minimum to make '
          + 'room for a picture.');
      } else {
        warnNote('The content is too long to accommodate an image. '
               + 'Please shorten the text before adding an image.',
          'The image is kept and is placed as soon as the copy leaves a line of '
          + 'space either side of it. The copy is never shortened, clipped or set '
          + `below the headline's ${textHeadStyle().min}px and the body's ${BODY.min}px to `
          + 'make room for a picture.');
      }
      return;
    }
    // A photograph with nowhere legal to go is the most actionable thing the
    // card can say, so it leads. It is HELD rather than placed badly or
    // shrunk to a sixth of its size, and it lands by itself the moment the
    // copy leaves room -- so the instruction is the whole message.
    if (imageHomeless()) {
      const names = homelessInsets().map(insetName).join(' or the ');
      warnNote(`No room for the ${names} — shorten the copy.`,
        `The ${names} is kept and will be placed as soon as there is space `
        + 'for it clear of the type, the bubbles and the lockup. Shorten the copy, '
        + 'or make the picture smaller.');
      return;
    }
    // `hidden` as well as `overflow`: the sweep can shrink the body until the
    // ink that REMAINS ends inside the guard while a line has still been
    // dropped, so overflow alone reports nothing and the copy would be cut
    // silently. That case was always reachable by loading a long card; the
    // supporting image, which shortens the area, is what made it common.
    if (isMeme()) {
      if (l.overflow || textRefused) {
        // The same shape the text card's refusal takes, for the same reason:
        // by the time this shows the edit has already been put back, so the
        // only useful instruction is the one in the line.
        warnNote('Shorten caption.',
          `A caption fills its panel between the ${MEME_EDGE}px margins, with the meme `
          + `text at ${MEME_CENTRE_SPEC.min}px and a panel caption at ${MEME_PANEL_SPEC.min}px `
          + '\u2014 the smallest this card sets them. Shorten it, or choose an '
          + 'arrangement with taller panels.');
      } else if (l.logoHit) {
        // The lockup moves itself out from under a caption at the BOTTOM,
        // but the corner it moves to is not automatically free: measured, a
        // long caption placed Top in the top panel inks from x 123 and the
        // top-left lockup runs 43..290, so the two meet. Advisory rather
        // than a refusal, and the lockup is painted last so it is never the
        // thing that disappears.
        warnNote('A caption runs under the TODAY logo.',
          'The lockup has already moved to the corner to clear a caption at the '
          + 'bottom, so there is nowhere left for it to go. Move this caption to '
          + 'Centre or Bottom, shorten it, or switch it off.');
      } else {
        sizeNote.className = 'size-note';
        sizeNote.textContent = '';
      }
      return;
    }
    if ((l.overflow || l.hidden || textRefused) && isText()) {
      // Short, red and outside the card, so it cannot reach the JPG. The
      // detail belongs in the tooltip rather than in the line: by the time
      // this shows, the edit has already been refused and the only useful
      // instruction is the one in the message.
      warnNote('Shorten text.',
        `The copy fills the card down to the lockup's clearance, with the `
        + `headline at ${textHeadStyle().min}px and the body at ${BODY.min}px — the smallest `
        + 'this card sets them. Shorten it, or split it across two cards.');
    } else if ((l.overflow || refusedCause) && isCommercial()) {
      // By the time this shows the edit has already been put back, so the
      // cause is read from the layout that was REFUSED rather than from the
      // one on screen. Short and red in the line, the numbers in the title.
      const cause = refusedCause || { where: l.overflowWhere, arrow: !!l.arrowHeld };
      const ladder = `The ladder steps 88 to `
        + `${CB_HEAD_SIZES[CB_HEAD_SIZES.length - 1]}px \u2014 ten points, the most the type `
        + 'may lose \u2014 and is walked before anything is refused.';
      if (cause.where === 'top') {
        warnNote('Shorten title.',
          'The top box grows downward as its copy wraps, and it has come down far '
          + 'enough to meet the headline box, which grows upward from the foot of '
          + 'the card. Shorten the title, or switch the eyebrow off.');
      } else {
        // "or turn the arrow off" was offered here and is NOT true: measured,
        // copy that is over with the arrow on is over with it off as well, so
        // the clause would send the writer to a control that cannot help.
        // The held arrow is a consequence of the copy, not a second remedy,
        // and belongs in the title.
        warnNote('Shorten headline.',
          `The headline runs past ${CB_HEAD_MAX_LINES} lines, which is the most this `
          + `card shows. ${ladder} Shorten it, or split it across two cards.`
          + (cause.arrow ? ' The arrow is held while the copy is over \u2014 it is never '
             + 'drawn outside the box.' : ''));
      }
    } else if (isCbDiscussion() && (l.overflow || l.ctaOver || textRefused)) {
      // TWO FAULTS, one note, and they are told apart because the writer can
      // only act on one of them at a time. The main block's is the band
      // between the lockup and the call to action; the call to action's is
      // its own line, which is never set smaller to fit -- the brief asks
      // for a shorter line instead, because its size is the Quote card's
      // eyebrow and is fixed by specification.
      if (l.ctaOver && !(l.overflow || textRefused)) {
        warnNote('Shorten the call to action.',
          'The call to action is one line at a fixed size \u2014 the Quote card\u2019s '
          + 'own eyebrow specification \u2014 and its box has reached the width of '
          + 'the text box above it. It is never set smaller to fit, so the '
          + 'answer is fewer words.');
      } else {
        warnNote('Shorten text.',
          `The discussion text is centred between the lockup and the call to `
          + `action and has filled that band. The ladder steps ${CBD_SIZES[0]} to `
          + `${CBD_SIZES[CBD_SIZES.length - 1]}px \u2014 the most the type may lose, and `
          + `${CBD_SIZES[CBD_SIZES.length - 1]} is the size the reference designs `
          + `set \u2014 and is walked before anything is refused. Shorten the text, `
          + 'or continue it onto another card.');
      }
    } else if (isCbQuote() && (l.overflow || refusedCause || l.insetHeld)) {
      // THREE FAULTS, one note. The quote's own is the ceiling: the white box
      // grows upward and may not eat the photograph it is laid over. The
      // picture's is the floor under the frame, and it is ADVISORY rather
      // than a refusal -- the copy wins, so the frame is held and put down
      // again by itself the moment there is room.
      if (l.overflow || refusedCause) {
        warnNote('Shorten quote.',
          `The quote box grows upward from the foot of the card and has reached the `
          + `photograph. The ladder steps ${CBQ_SIZES[0]} to `
          + `${CBQ_SIZES[CBQ_SIZES.length - 1]}px \u2014 the most the type may lose \u2014 and is `
          + 'walked before anything is refused. Shorten the quote, or split it '
          + 'across two cards.');
      } else {
        warnNote('No room for the image.',
          'The quote has grown up the card until there is nowhere left inside the '
          + 'photograph for the image\u2019s frame, so it is held rather than drawn '
          + 'over the eyebrow or off the edge. The frame is one approved size and '
          + 'is never shrunk to fit; shorten the quote and it is put back by '
          + 'itself, where you left it.');
      }
    } else if (l.overflow && isQuote()) {
      sizeNote.className = 'size-note is-warning';
      sizeNote.textContent = `Quote is too long — it will not fit on the card even at `
        + `${QUOTE.min}px, which is the TODAY quote size and the smallest this card sets. `
        + 'Shorten the quote, or hide the caption.';
    } else if (l.overflow) {
      sizeNote.className = 'size-note is-warning';
      const hs = headStyle();
      const where = align.v === 'original' ? 'above the centre line' : 'inside the text area';
      sizeNote.textContent = hs.fixed
        ? `Copy is too long — it will not fit ${where} at ${hs.label}'s ${hs.fixed}px, which is a fixed size. Shorten the headline or dek, or switch font.`
        : `Copy is too long — it will not fit ${where} even at ${hs.min}px. Shorten the headline or dek.`;
    } else {
      /* Nothing to say when the copy fits: the note collapses to zero height
         (.size-note:empty) so it never costs a line of the page. */
      sizeNote.className = 'size-note';
      sizeNote.textContent = '';
    }
  }

  function drawDragHighlight() {
    if (!fileDragOver) return;
    // On a meme card the useful thing to say is WHICH of up to four panels
    // the file would land in, so the wash is drawn on that one. Every other
    // style has a single photograph, and the whole canvas is right for it.
    // Transient editing feedback either way: cleared on drop and on leave,
    // and it is drawn after the export path has read the canvas.
    if (isMeme()) {
      const rects = memeRects();
      const r = rects[memeDropAt] || null;
      if (!r) return;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 81, 60, 0.18)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#ff513c';
      ctx.lineWidth = Math.max(4, W * 0.006);
      ctx.setLineDash([W * 0.02, W * 0.012]);
      ctx.strokeRect(r.x + ctx.lineWidth, r.y + ctx.lineWidth,
                     r.w - ctx.lineWidth * 2, r.h - ctx.lineWidth * 2);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(255, 81, 60, 0.18)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ff513c';
    ctx.lineWidth = Math.max(4, W * 0.006);
    ctx.setLineDash([W * 0.02, W * 0.012]);
    ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - ctx.lineWidth * 2, H - ctx.lineWidth * 2);
    ctx.restore();
  }

  /* ---------- the meme card's panels and captions ---------- */

  function selectMemePanel(i) {
    const n = (i == null || i < 0 || i >= memeCount()) ? -1 : i;
    if (n === memeSel) return;
    memeSel = n;
    syncMemeControls();
    render();
  }

  function setMemePanelImage(i, img) {
    if (i < 0 || i >= MEME_SLOTS) return;
    // The same four fields the background and every bubble carry, so
    // panelImageMetrics() and drawPanelImage() work on this unchanged.
    memePanels[i] = img ? { img, scaleMultiplier: 1, panX: 0, panY: 0 } : null;
    if (img) memeSel = i;
    else if (memeSel === i) memeSel = -1;
    syncMemeControls();
    render();
  }

  function removeMemePanel(i) { setMemePanelImage(i, null); }

  /* ---------- Commercial Break controls ---------- */

  // THE COLOURS ARE THE TEMPLATE'S, NOT THE WRITER'S. A Background and a
  // Headline box control shipped here and were removed by request: the card
  // is to be set in the reference's own colours until three approved
  // combinations arrive as presets, which is a later phase. Nothing picks a
  // surface now, so the card draws CB_BG and CB_WHITE outright and there is
  // no per-card colour to keep in step.

  function setCbPhoto(img) {
    cbPhoto = img ? { img, scaleMultiplier: 1, panX: 0, panY: 0 } : null;
    syncCbControls();
    render();
  }

  // THE INSET IS THE QUOTE CARD'S OWN PICTURE, and the only one of the three
  // Commercial Break pictures that is not simply the card's background: the
  // well's photograph IS `cbPhoto`, shared with the Title card, which is why
  // that control is in the shared panel and this one is not.
  function setCbqInset(img) {
    // It arrives where the references put it, upper right, and there is no
    // size to fit: the frame is one approved rect.
    cbqInset = img ? { img, scaleMultiplier: 1, panX: 0, panY: 0,
                       x: CBQ_INSET_X, y: CBQ_INSET_TOP } : null;
    cbqSel = !!img;
    cbqAdj = false;
    syncCbqControls();
    render();
  }

  function syncCbqControls() {
    const has = !!(cbqInset && cbqInset.img);
    const lbl = document.getElementById('cbqInsetPick');
    const rm = document.getElementById('cbqInsetRemove');
    const opts = document.getElementById('cbqInsetOpts');
    if (lbl) lbl.textContent = has ? 'Replace' : 'Add image';
    if (rm) rm.hidden = !has;
    if (opts) opts.hidden = !has;
    const zoom = document.getElementById('cbqInsetZoom');
    if (zoom && has) zoom.value = String(cbqInset.scaleMultiplier || 1);
    const adj = document.getElementById('cbqInsetAdjust');
    if (adj) {
      adj.hidden = !has;
      adj.setAttribute('aria-pressed', String(!!cbqAdj));
      adj.classList.toggle('active', !!cbqAdj);
    }
    const eb = document.getElementById('cbqEyebrowToggle');
    if (eb) eb.checked = shown.cbqEyebrow;
  }

  (() => {
    const file = document.getElementById('cbqInsetFile');
    if (file) {
      file.addEventListener('change', () => {
        const f = file.files && file.files[0];
        // Cleared on every change, or choosing the SAME file again fires
        // nothing at all -- the Cover card's own finding.
        if (f) decodeImage(f).then(setCbqInset).catch(() => {});
        file.value = '';
      });
    }
    const rm = document.getElementById('cbqInsetRemove');
    if (rm) rm.addEventListener('click', () => setCbqInset(null));
    // THE SECOND EDITING MODE IS SAID OUT LOUD, which is this repository's
    // own rule: a double-click that silently changes what a drag means was
    // the fault the inset image was found with. A second click on the frame
    // does the same thing.
    const adj = document.getElementById('cbqInsetAdjust');
    if (adj) {
      adj.addEventListener('click', () => {
        if (!cbqInset) return;
        cbqAdj = !cbqAdj;
        syncCbqControls();
        render();
      });
    }
    const zoom = document.getElementById('cbqInsetZoom');
    if (zoom) {
      zoom.addEventListener('input', () => {
        if (!cbqInset) return;
        cbqInset.scaleMultiplier = +zoom.value;
        render();
      });
    }
    // Reset is the undo for a CROP, which here is the zoom plus the pan --
    // the only two things that can hide part of the artwork, and the reason
    // the frame is built from the picture's own aspect in the first place.
    const reset = document.getElementById('cbqInsetReset');
    if (reset) {
      reset.addEventListener('click', () => {
        if (!cbqInset) return;
        cbqInset.scaleMultiplier = 1;
        cbqInset.panX = 0;
        cbqInset.panY = 0;
        if (zoom) zoom.value = '1';
        render();
      });
    }
    const eb = document.getElementById('cbqEyebrowToggle');
    if (eb) eb.addEventListener('change', () => { shown.cbqEyebrow = eb.checked; render(); });
  })();

  function syncCbControls() {
    const has = !!(cbPhoto && cbPhoto.img);
    const lbl = document.getElementById('cbPhotoPick');
    const rm = document.getElementById('cbPhotoRemove');
    const zoomRow = document.getElementById('cbPhotoOpts');
    if (lbl) lbl.textContent = has ? 'Replace' : 'Add photo';
    if (rm) rm.hidden = !has;
    if (zoomRow) zoomRow.hidden = !has;
    const eb = document.getElementById('cbEyebrowToggle');
    const ar = document.getElementById('cbArrowToggle');
    if (eb) eb.checked = shown.cbEyebrow;
    if (ar) ar.checked = shown.cbArrow;
    const row = document.getElementById('cbColourRow');
    if (row) {
      row.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.v === cbColour);
      });
    }
  }

  // THREE APPROVED COMBINATIONS, so this is a selector and never a colour
  // picker: the card draws whichever record was chosen and nothing else can
  // be put on it. syncInkVars() is called for the caret, the placeholder
  // and the rings, which travel with the preset as the type does.
  function setCbColour(key) {
    if (!CB_PRESETS.some((x) => x.key === key) || key === cbColour) return;
    cbColour = key;
    syncCbControls();
    syncInkVars();
    render();
  }

  (() => {
    const file = document.getElementById('cbPhotoFile');
    if (file) {
      file.addEventListener('change', () => {
        const f = file.files && file.files[0];
        // Cleared on every change, or choosing the SAME file again fires
        // nothing at all -- the Cover card's own finding.
        if (f) decodeImage(f).then(setCbPhoto).catch(() => {});
        file.value = '';
      });
    }
    const rm = document.getElementById('cbPhotoRemove');
    if (rm) rm.addEventListener('click', () => setCbPhoto(null));
    const zoom = document.getElementById('cbPhotoZoom');
    if (zoom) {
      zoom.addEventListener('input', () => {
        if (!cbPhoto) return;
        cbPhoto.scaleMultiplier = +zoom.value;
        render();
      });
    }
    // Reset is the undo for a crop, which is the zoom plus the pan and the
    // only thing on this card that can move a picture -- the same control
    // the social comment and the meme panel carry.
    const reset = document.getElementById('cbPhotoReset');
    if (reset) {
      reset.addEventListener('click', () => {
        if (!cbPhoto) return;
        cbPhoto.scaleMultiplier = 1;
        cbPhoto.panX = 0;
        cbPhoto.panY = 0;
        if (zoom) zoom.value = '1';
        render();
      });
    }
    const eb = document.getElementById('cbEyebrowToggle');
    if (eb) eb.addEventListener('change', () => { shown.cbEyebrow = eb.checked; render(); });
    const ar = document.getElementById('cbArrowToggle');
    // The checkbox is NOT refused and must not be: the arrow is HELD where
    // there is no room for it, the card says so, and switching it off is one
    // of the two answers the warning offers. Measured over a corpus of
    // lengths, no copy exists that fits with the arrow off and does not fit
    // with it on -- the ladder's ten points absorb the mark's 0.86em of one
    // line every time -- so a refusal here would be a branch nothing can
    // reach and nothing can test.
    if (ar) ar.addEventListener('change', () => {
      refusedCause = null;
      shown.cbArrow = ar.checked;
      render();
    });
    const row = document.getElementById('cbColourRow');
    if (row) {
      row.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) setCbColour(b.dataset.v);
      });
    }
    syncCbControls();
    syncCbqControls();
  })();

  function loadMemeFile(i, file) {
    decodeImage(file).then((img) => setMemePanelImage(i, img)).catch(() => {});
  }

  function setMemeZoom(i, z) {
    const p = memePanels[i];
    if (!p) return;
    p.scaleMultiplier = clamp(z, 1, MAX_ZOOM);
    render();
  }

  // Reset is the undo for a crop: the photograph back to cover, centred.
  function resetMemePanel(i) {
    const p = memePanels[i];
    if (!p) return;
    p.scaleMultiplier = 1; p.panX = 0; p.panY = 0;
    syncMemeControls();
    render();
  }

  // Reordering moves the PANEL -- its photograph AND its caption together --
  // so the third reaction can be made the first without re-uploading
  // anything. The caption's markup is the card's content, so it travels with
  // the record rather than being retyped; swapping the two editables is the
  // one place that happens, which is what puts the new order into getState()
  // and so into the thumbnail, the reload and the export.
  function swapMemePanels(i, j) {
    const n = memeCount();
    if (i === j || i < 0 || i >= n || j < 0 || j >= n) return false;
    const p = memePanels[i]; memePanels[i] = memePanels[j]; memePanels[j] = p;
    const a = memeCapEl(i);
    const b = memeCapEl(j);
    if (a && b) { const html = a.innerHTML; a.innerHTML = b.innerHTML; b.innerHTML = html; }
    const c = { ...memeCaps[i] };
    Object.assign(memeCaps[i], memeCaps[j]);
    Object.assign(memeCaps[j], c);
    memeSel = j;
    textGood = null;
    syncMemeControls();
    render();
    return true;
  }

  // The arrows are the same operation between neighbours, so they go
  // through it rather than beside it.
  function moveMemePanel(i, dir) { return swapMemePanels(i, i + dir); }

  // THE TWO CAPTION TREATMENTS ARE ALTERNATIVES, never both at once. Every
  // reference uses one or the other, and with both on they overlap -- a
  // four-panel card lays the centred caption straight across Caption 1 and
  // Caption 2. So switching one on switches the other side off, which is
  // one click either way rather than four to clear before the choice is
  // allowed. NOTHING is discarded: `shown` has never touched a block's
  // markup, so the words of whichever side went dark are still there when
  // it comes back -- the same promise an arrangement change keeps.
  function memeExclude(i) {
    if (!memeCaps[i] || !memeCaps[i].shown) return;
    if (i === MEME_CENTRE) {
      for (let k = 0; k < MEME_SLOTS; k++) memeCaps[k].shown = false;
    } else {
      memeCaps[MEME_CENTRE].shown = false;
    }
  }

  function setMemeCap(i, props) {
    if (!memeCaps[i]) return;
    Object.assign(memeCaps[i], props);
    if (props && props.shown) memeExclude(i);
    textGood = null;
    syncMemeControls();
    render();
  }

  /* ---------- the meme card's hit targets ---------- */

  // In the OVERLAY, beside the bubbles' circles, the inset frames' rects and
  // the checkboxes -- hit-testing belongs to the overlay and not to the order
  // things were painted in, which is what keeps a panel reachable under the
  // type and keeps every selection ring out of toDataURL. .bubble-layer is
  // pointer-events: none, so each child has to re-enable it.
  const memeGroup = document.createElementNS(SVGNS, 'g');
  memeGroup.setAttribute('class', 'meme-layer');
  let memeDrag = null;

  // NOTHING OF THE OVERLAY GOES NEAR A CAPTION. The grip that used to drag
  // one is gone with the drag itself: a caption is one of three positions
  // and dragging is the photographs' gesture alone, so the only nodes in
  // here are the panels' own chrome.
  function syncMemeLayer() {
    if (memeGroup.parentNode !== bubbleLayer) bubbleLayer.appendChild(memeGroup);
    if (!isMeme()) { memeGroup.textContent = ''; return; }
    const rects = memeRects();
    while (memeGroup.childNodes.length > rects.length) memeGroup.lastChild.remove();
    rects.forEach((r, i) => {
      let node = memeGroup.childNodes[i];
      if (!node) {
        node = document.createElementNS(SVGNS, 'rect');
        memeGroup.appendChild(node);
      }
      node.dataset.i = String(i);
      let cls = 'meme-hit';
      if (memeSel === i) cls += ' is-sel';
      if (!memePanels[i]) cls += ' is-empty';
      // While a photograph is being dragged towards another panel: the one
      // it would land in, and the one it came from. Overlay only, so neither
      // can reach the export.
      if (memeDrag && memeDrag.over >= 0) {
        if (memeDrag.over === i) cls += ' is-target';
        else if (memeDrag.panel === i) cls += ' is-source';
      }
      if (node.getAttribute('class') !== cls) node.setAttribute('class', cls);
      node.setAttribute('x', String(r.x));
      node.setAttribute('y', String(r.y));
      node.setAttribute('width', String(r.w));
      node.setAttribute('height', String(r.h));
    });
  }

  // A drag inside a panel pans the photograph in it -- the panel itself is
  // the arrangement and does not move. panBy() clamps to the overflow of
  // THAT panel's bbox, so the photograph cannot be dragged out of its own
  // panel or into its neighbour.
  function onMemePanelDown(i, e) {
    selectMemePanel(i);
    const p = memePanels[i];
    if (!p || !p.img) return;
    // preventDefault() below stops the browser moving focus, so a caption
    // being edited would never blur -- and blur is where the punctuation
    // tidy-up and the quote marks run. Let it go first.
    if (MEME_EDIT.indexOf(document.activeElement) >= 0) document.activeElement.blur();
    e.preventDefault();
    const c = clientToCanvas(e.clientX, e.clientY);
    memeDrag = { panel: i, startX: c.x, startY: c.y, panX: p.panX, panY: p.panY, over: -1 };
    e.target.setPointerCapture(e.pointerId);
  }

  // ONE drag, two meanings, and WHERE IT IS RELEASED decides which. Inside
  // its own panel it pans the photograph, which is the crop. Over a
  // DIFFERENT panel the pan FREEZES and that panel lights up: the gesture
  // has visibly become a move, and dragging back into the original panel
  // resumes the pan from where it stopped, so a pan that wanders cannot
  // quietly keep panning and nothing is decided until the hand lets go.
  function onMemePanelMove(e) {
    if (!memeDrag || memeDrag.panel == null) return;
    const p = memePanels[memeDrag.panel];
    const rects = memeRects();
    const r = rects[memeDrag.panel];
    if (!p || !r) return;
    const c = clientToCanvas(e.clientX, e.clientY);
    const at = memePanelAt(c.x, c.y);
    const over = (at >= 0 && at !== memeDrag.panel) ? at : -1;
    if (over !== memeDrag.over) { memeDrag.over = over; syncMemeLayer(); }
    if (over >= 0) return;      // frozen: this is a move now, not a crop
    panBy(p, { minX: r.x, maxX: r.x + r.w, minY: r.y, maxY: r.y + r.h },
          c.x - memeDrag.startX, c.y - memeDrag.startY, memeDrag.panX, memeDrag.panY);
    render();
  }

  document.addEventListener('pointermove', (e) => {
    if (memeDrag) onMemePanelMove(e);
  });
  document.addEventListener('pointerup', () => {
    if (!memeDrag) return;
    const d = memeDrag;
    memeDrag = null;
    // Released over a DIFFERENT panel, the drag was a move rather than a
    // crop. Over its own panel, or anywhere else, it was the crop and the
    // photograph is already where the hand left it.
    if (d.over >= 0 && d.over !== d.panel) {
      swapMemePanels(d.panel, d.over);
      return;
    }
    render();
  });

  // Clicking away from the card's own chrome drops the panel selection, the
  // way it drops a bubble's and an inset image's.
  document.addEventListener('pointerdown', (e) => {
    if (!isMeme() || memeSel < 0 || memeDrag) return;
    if (e.target.closest && (e.target.closest('.card-stage')
        || e.target.closest('.meme-panel-group'))) return;
    selectMemePanel(-1);
  });

  /* ---------- the meme card's toolbar ---------- */

  const memeLayoutSelect = document.getElementById('memeLayoutSelect');
  const memePhotoRow = document.getElementById('memePhotoRow');
  const memePhotoGroup = memePhotoRow && memePhotoRow.closest('.control-group');
  const memeShowRow = document.getElementById('memeShowRow');
  const memeCapGroup = document.getElementById('memeCapGroup');
  const memeCapRow = document.getElementById('memeCapRow');
  const memeCapLabel = document.getElementById('memeCapLabel');

  function memeCapName(i) { return i === MEME_CENTRE ? 'Meme text' : `Caption ${i + 1}`; }

  // Which caption the Caption controls act on: the one being edited, else
  // the selected panel's, else the first one there is. Derived rather than
  // stored, so it cannot point at a caption the arrangement stopped showing.
  function memeCapTarget() {
    const i = MEME_EDIT.indexOf(lastEdited);
    if (i >= 0 && memeLive(i)) return i;
    if (memeSel >= 0 && memeLive(memeSel)) return memeSel;
    for (let k = 0; k <= MEME_CENTRE; k++) if (memeLive(k)) return k;
    return -1;
  }

  if (memeLayoutSelect) {
    MEME_ORDER.forEach((k) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = MEME_LAYOUTS[k].name;
      memeLayoutSelect.appendChild(o);
    });
    memeLayoutSelect.addEventListener('change', (e) => setMemeLayout(e.target.value));
  }

  function buildMemePhotos() {
    if (!memePhotoRow) return;
    memePhotoRow.textContent = '';
    const n = memeCount();
    if (memePhotoGroup) memePhotoGroup.hidden = n === 0;
    if (!n) return;

    const slots = document.createElement('div');
    slots.className = 'meme-slots';
    for (let i = 0; i < n; i++) {
      const p = memePanels[i];
      const slot = document.createElement('span');
      slot.className = 'meme-slot';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'meme-btn' + (p ? ' has-image' : '') + (memeSel === i ? ' is-sel' : '');
      btn.id = `memeBtn${i}`;
      btn.title = p ? `Replace the photo in panel ${i + 1}` : `Add a photo to panel ${i + 1}`;
      btn.setAttribute('aria-label', btn.title);
      if (p && p.img) btn.style.backgroundImage = `url(${thumbOf(p.img)})`;
      else btn.textContent = String(i + 1);

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.className = 'file-input';
      input.id = `memeFile${i}`;
      input.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) loadMemeFile(i, f);
        // Choosing the SAME file again fires nothing at all unless the input
        // is cleared, which is exactly the "replace it with that one after
        // all" case.
        e.target.value = '';
      });
      btn.addEventListener('click', () => { selectMemePanel(i); input.click(); });
      btn.addEventListener('dragover', (e) => {
        e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
        btn.classList.add('drag-over');
      });
      btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
      btn.addEventListener('drop', (e) => {
        e.preventDefault(); btn.classList.remove('drag-over');
        loadMemeFile(i, e.dataTransfer.files && e.dataTransfer.files[0]);
      });

      slot.appendChild(btn);
      slot.appendChild(input);
      slots.appendChild(slot);
    }
    memePhotoRow.appendChild(slots);

    // The selected panel's own options, and only while one IS selected --
    // the rule the two inset groups already follow, and what keeps the
    // toolbar from growing a row per panel.
    if (memeSel < 0 || memeSel >= n) return;
    const opts = document.createElement('div');
    opts.className = 'meme-options';
    const p = memePanels[memeSel];

    const mini = (text, title, fn, off) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-mini';
      b.textContent = text;
      b.title = title;
      b.disabled = !!off;
      b.addEventListener('click', fn);
      opts.appendChild(b);
      return b;
    };

    if (p) {
      const zl = document.createElement('label');
      zl.textContent = 'Zoom';
      zl.htmlFor = 'memeZoom';
      const zoom = document.createElement('input');
      zoom.type = 'range'; zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.01';
      zoom.id = 'memeZoom';
      zoom.value = String(p.scaleMultiplier);
      zoom.addEventListener('input', (e) => setMemeZoom(memeSel, parseFloat(e.target.value)));
      opts.appendChild(zl);
      opts.appendChild(zoom);
      mini('Reset', 'Put the photograph back to its uncropped position', () => resetMemePanel(memeSel));
      mini('Remove', `Remove the photo from panel ${memeSel + 1}`, () => removeMemePanel(memeSel));
    }
    mini('↑', 'Move this panel earlier, with its caption',
         () => moveMemePanel(memeSel, -1), memeSel === 0);
    mini('↓', 'Move this panel later, with its caption',
         () => moveMemePanel(memeSel, 1), memeSel === n - 1);
    memePhotoRow.appendChild(opts);
  }

  function buildMemeShow() {
    if (!memeShowRow) return;
    memeShowRow.textContent = '';
    const n = memeCount();
    const order = [MEME_CENTRE];
    for (let i = 0; i < n; i++) order.push(i);
    order.forEach((i) => {
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = `memeShow${i}`;
      cb.checked = !!memeCaps[i].shown;
      cb.addEventListener('change', (e) => setMemeCap(i, { shown: e.target.checked }));
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(' ' + memeCapName(i)));
      memeShowRow.appendChild(lab);
    });
  }

  function buildMemeCap() {
    if (!memeCapRow || !memeCapGroup) return;
    const i = memeCapTarget();
    memeCapGroup.hidden = i < 0;
    memeCapRow.textContent = '';
    if (i < 0) return;
    memeCapLabel.textContent = memeCapName(i);

    const seg = (items, now, fn) => {
      const g = document.createElement('div');
      g.className = 'segmented';
      items.forEach(([key, name, title]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = name;
        if (title) b.title = title;
        b.dataset.v = key;
        if (key === now) b.classList.add('active');
        b.setAttribute('aria-pressed', String(key === now));
        b.addEventListener('click', () => fn(key));
        g.appendChild(b);
      });
      memeCapRow.appendChild(g);
      return g;
    };

    // The three the brief names, and the WHOLE of where a caption can go.
    // Nothing is free between them: text does not move under the pointer on
    // this card, so a caption is always exactly where a button put it.
    seg([['top', 'Top'], ['center', 'Centre'], ['bottom', 'Bottom']],
        memeCaps[i].place, (k) => setMemeCap(i, { place: k }));
    seg(MEME_BOXES.map((b) => [b.key, b.name]), memeCaps[i].box,
        (k) => setMemeCap(i, { box: k }));
  }

  function syncMemeControls() {
    if (memeLayoutSelect && memeLayoutSelect.value !== memeLayout) {
      memeLayoutSelect.value = memeLayout;
    }
    buildMemePhotos();
    buildMemeShow();
    buildMemeCap();
  }

  /* ---------- colour helpers ---------- */

  function hex(rgb) {
    return '#' + rgb.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // In order: leave adjust mode, then deselect.
    if (adjusting) { e.preventDefault(); setAdjust(false); render(); return; }
    if (selected >= 0) { e.preventDefault(); select(-1); render(); }
  });

  // A click anywhere that is not a bubble or its controls drops the
  // selection, so the chrome does not linger over a finished card.
  // Clicking away finishes editing the image, the way it finishes a bubble.
  document.addEventListener('pointerdown', (e) => {
    if (!insetSel || imageDrag) return;
    if (e.target.closest && (e.target.closest('.image-hit')
        || e.target.closest('.ctl-support') || e.target.closest('.ctl-social'))) return;
    insetSel = null;
    adjusting = false;
    syncImageControls();
    render();
  });

  document.addEventListener('pointerdown', (e) => {
    if (selected < 0 || bubbleDrag) return;
    if (e.target.closest && (e.target.closest('.bubble-hit') || e.target.closest('.bubble-group'))) return;
    select(-1);
    render();
  });

  // The Quote card's frame, the same way: clicking away finishes editing it,
  // so the ring does not linger over a card that is done and the next click
  // on it starts the two-stage gesture from the top again.
  document.addEventListener('pointerdown', (e) => {
    if ((!cbqSel && !cbqAdj) || cbqDrag) return;
    if (e.target.closest && (e.target.closest('.image-hit')
        || e.target.closest('.ctl-cbq-inset'))) return;
    cbqDeselect();
  });

  /* ---------- upload ---------- */

  function buildUploadSlot() {
    uploadRow.innerHTML = '';
    const slot = document.createElement('div');
    slot.className = 'upload-slot' + (photo && photo.img ? ' has-image' : '');

    const label = document.createElement('span');
    // The two names the toolbar uses throughout: this one FILLS the card and
    // sits behind everything; the other is a picture placed WITHIN it.
    label.textContent = 'Background image';
    label.className = 'control-label';

    // A CLEAN BUTTON RATHER THAN A NATIVE FILE INPUT, which is what the
    // inset image, the social comment and both Commercial Break pictures
    // already use: a `<label>` carrying the button's look over an input
    // that is hidden but still in the DOM, so it is native, reachable from
    // the keyboard, and `setInputFiles` still finds it. The input keeps the
    // id `file-0` -- this repository's standing rule, and what means
    // nothing that binds to it had to change.
    const pick = document.createElement('label');
    pick.className = 'btn-upload';
    pick.htmlFor = 'file-0';
    pick.appendChild(uploadIcon());
    pick.appendChild(document.createTextNode(
      photo && photo.img ? 'Replace image' : 'Add background image'));

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'file-input sr-field';
    fileInput.id = 'file-0';
    fileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) loadFile(f);
    });

    // A ZOOM WITH NOTHING TO ZOOM IS NOT BUILT AT ALL, where it used to be
    // built disabled. That is the pattern three of the four pictures here
    // already follow -- `imageOpts`, `socialOpts` and `cbPhotoOpts` are all
    // `hidden = !has` -- and it is the "a control with no answers can only
    // make the card wrong" rule the meme card's Align already follows.
    const hasPhoto = !!(photo && photo.img);
    const zoomRow = document.createElement('div');
    zoomRow.className = 'zoom-row';
    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'slider-label';
    zoomLabel.textContent = 'Zoom';
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.01';
    zoom.id = 'bgZoom';
    zoom.value = String(hasPhoto ? photo.scaleMultiplier : 1);
    zoom.addEventListener('input', (e) => {
      // A zoom brings a different part of the photograph under the type.
      if (photo) {
        photo.scaleMultiplier = parseFloat(e.target.value);
        releasePicks();
        render();
      }
    });

    slot.addEventListener('dragover', (e) => {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      slot.classList.add('drag-over');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault(); slot.classList.remove('drag-over');
      loadFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    zoomRow.appendChild(zoomLabel); zoomRow.appendChild(zoom);
    slot.appendChild(label); slot.appendChild(pick); slot.appendChild(fileInput);
    if (hasPhoto) slot.appendChild(zoomRow);
    uploadRow.appendChild(slot);
  }

  // One drawn glyph for the upload buttons, in the spec every other mark in
  // this interface is drawn to -- a 24 viewBox, `fill: none`, currentColor
  // at width 2, round caps, aria-hidden. Drawn rather than a file for the
  // reason the list's bullet and the Food card's star are: a glyph renders
  // differently wherever the tool is opened, and the illustration folder's
  // file count is asserted against the registry.
  function uploadIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M12 16V4m0 0L7 9m5-5 5 5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2');
    svg.appendChild(path);
    return svg;
  }

  // Decoding is shared; what happens afterwards is not. The background's
  // own reset (a picked colour means nothing in a new image) must not fire
  // when a bubble is loaded.
  function decodeImage(file) {
    return new Promise((res, rej) => {
      if (!file || !file.type || !file.type.startsWith('image/')) { rej(); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (window.CardStore) window.CardStore.rememberSource(img, file);
        res(img);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(); };
      img.src = url;
    });
  }

  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // The bytes ride on the image, so a saved card re-decodes the file the
      // writer chose rather than a re-encode of it. See assets/store.js.
      if (window.CardStore) window.CardStore.rememberSource(img, file);
      photo = { img, scaleMultiplier: 1, panX: 0, panY: 0 };
      URL.revokeObjectURL(url);
      // CHOOSING A PHOTOGRAPH IS CHOOSING A BACKGROUND, so it takes the
      // colour off: the two are alternatives and the last choice wins. The
      // colour's record is one key, so going back is one click and the
      // photograph and its crop are never touched by either direction.
      bgKey = null;
      syncBgRow();
      syncGradientEnabled();
      releasePicks();
      buildUploadSlot();
      render();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  /* ---------- background colour ---------- */

  // The preview is the SWATCH asset in a CSS background, not the 1200x1500
  // file scaled down: pointing the full artwork at a 26px box costs a decode
  // and a scale per swatch, which is the measured mistake
  // `assets/logo-black.build.py` exists for.
  function buildBgRow() {
    if (!bgRow) return;
    bgRow.textContent = '';
    if (!BACKGROUNDS.length) return;
    // A FLAT GROUND NEEDS NO PREVIEW ASSET, because the preview IS the colour.
    // `--bg-swatch` already takes a bare colour -- the None chip has always
    // put `CARD_BG` in it -- so the stylesheet needed no rule for this.
    const chip = (key, name, title, url, hex) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bg-swatch' + (key === null ? ' is-none' : '');
      b.dataset.bg = key === null ? 'none' : key;
      b.title = title;
      b.setAttribute('aria-label', title);
      if (url) b.style.setProperty('--bg-swatch', `url("${url}")`);
      else b.style.setProperty('--bg-swatch', hex || CARD_BG);
      b.addEventListener('click', () => setBg(key));
      return b;
    };
    // NONE IS THE CARD'S OWN GROUND and is drawn as that colour rather than
    // as a crossed-out box, because that is literally what the canvas fills
    // when no colour is chosen and no photograph is loaded. It is not a
    // seventh background: it is how a colour is taken off, and without it a
    // colour would be a one-way door on a card -- the cost the lockup's pin
    // accepts and a background cannot.
    bgRow.appendChild(chip(null, 'None', 'No background colour'));
    BACKGROUNDS.forEach((b) => bgRow.appendChild(chip(
      b.key, b.name, `${b.name} background`,
      b.file ? `../../assets/backgrounds/swatch/${b.file}` : null, b.hex)));
    syncBgRow();
  }

  function syncBgRow() {
    if (!bgRow) return;
    const on = bgKey || 'none';
    [...bgRow.children].forEach((b) => {
      const is = b.dataset.bg === on;
      b.classList.toggle('active', is);
      b.setAttribute('aria-pressed', String(is));
    });
  }

  // A COLOUR REPLACES THE PHOTOGRAPH AT PAINT TIME AND NEVER IN STATE. The
  // `photo` record, its zoom and its pan are left exactly as they are, so
  // going back and forth between a colour and a picture costs nothing and
  // loses nothing -- which the brief asks for and which falls out of this
  // shape rather than needing a stash to restore from.
  function setBg(key) {
    if (key !== null && !BG_BY_KEY[key]) return;
    if ((bgKey || null) === key) return;
    bgKey = key;
    syncBgRow();
    // The gradient's own settings stay in `grad`; only whether it is DRAWN
    // follows the background, so a photograph coming back restores the
    // strength and height the writer set.
    syncGradientEnabled();
    releasePicks();
    render();
  }

  /* ---------- the one override rule ---------- */

  // A MANUAL PICK HOLDS UNTIL THE BACKGROUND OR THE COMPOSITION CHANGES, and
  // this is the ONE place that happens -- for the type AND for the lockup,
  // which were asked to share a lifetime rather than carry two. Ordinary
  // editing, ordinary re-rendering and every unrelated control leave a pick
  // exactly where the writer put it.
  // THE LIST IS THE BRIEF'S OWN section 4 and nothing more: choosing a
  // colour, uploading or replacing a photograph, panning it, zooming it, the
  // gradient's switch, its strength, its height, and Place. A clear is NOT a
  // change of colour -- it hands the decision back to `judgeInk()` and
  // `judgeLogo()`, which run on the next render and may well resolve to the
  // same colour that was pinned.
  function releasePicks() {
    ink = null;
    logoKey = null;
    syncInkRows();
    syncInkVars();
    syncLogoRow();
  }

  /* ---------- logo colour ---------- */

  // The preview is the asset itself in an <img>, not a drawing of it, each on
  // the backdrop that makes it legible: dark behind the white lockup, light
  // behind the black one.
  function buildLogoRow() {
    logoRow.textContent = '';
    LOGOS.forEach((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `logo-pick is-${l.key}`;
      b.dataset.logo = l.key;
      // A BRAND NAMES ITS OWN MARK. Without this the Jenna & Sheinelle
      // chips would read "Colour TODAY logo" for a lockup that is not the
      // TODAY one; with no record the expression is the string it replaced.
      b.title = `${l.name} ${BRAND.logoName || 'TODAY'} logo`;
      b.setAttribute('aria-label', b.title);
      const img = document.createElement('img');
      img.src = `../../assets/${l.file}`;
      img.alt = '';
      b.appendChild(img);
      b.addEventListener('click', () => setLogo(l.key));
      logoRow.appendChild(b);
    });
    syncLogoRow();
  }

  // THE ROW SAYS WHAT IS DRAWN, not what is stored. With no third chip the
  // only honest thing for it to show is the RESOLVED colour, so an automatic
  // card that flipped to black marks Black -- and the writer sees the state
  // the card is actually in rather than a row with nothing lit.
  function syncLogoRow() {
    const on = logoResolved();
    [...logoRow.children].forEach((b) => {
      const is = b.dataset.logo === on;
      b.classList.toggle('active', is);
      b.setAttribute('aria-pressed', String(is));
    });
  }

  // A CLICK PINS, and from then on automatic never overrides it. Pinning is
  // ONE-WAY on a card, which is the accepted cost of keeping two chips; a
  // new card starts automatic again.
  function setLogo(key) {
    if (!logoImgs[key]) return;
    logoKey = key;
    syncLogoRow();
    render();
  }

  /* ---------- type colour ---------- */

  // Built in JS rather than written out in the markup so the swatch colour,
  // the accessible name and the value can only ever come from one table.
  function buildInkRows() {
    const swatch = (c, selected, onPick, auto) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ink-swatch' + (selected ? ' active' : '') + (auto ? ' is-auto' : '');
      b.style.setProperty('--ink', c.hex || eyebrowResolved());
      b.dataset.ink = c.hex === null ? 'auto' : c.hex;
      b.title = c.hex === null ? `${c.name} — ${c.note}`
        : c.note ? `${c.name} ${c.hex.toUpperCase()} — ${c.note}`
        : `${c.name} ${c.hex.toUpperCase()}`;
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(selected));
      b.addEventListener('click', onPick);
      return b;
    };
    inkRow.textContent = '';
    TEXT_INKS.forEach((c) => inkRow.appendChild(
      swatch(c, c.hex === inkResolved(), () => setInk(c.hex))));
    eyebrowRow.textContent = '';
    EYEBROW_INKS.forEach((c) => eyebrowRow.appendChild(
      swatch(c, c.hex === eyebrowInk, () => setEyebrowInk(c.hex), c.hex === null)));
  }

  // Both rows are re-marked on either change, because the Automatic chip
  // shows the colour it is inheriting and so has to repaint when the body
  // colour moves under it.
  // THE ROW SAYS WHAT IS DRAWN, never what is stored. An automatic card has
  // no stored colour, so the only honest thing for the swatches to show is
  // the RESOLVED one -- which is also what the brief asks for in its own
  // words: "the selected text color swatch should automatically reflect the
  // current rendered text color". There is no third swatch and no Auto chip,
  // by request.
  function syncInkRows() {
    // AN EYEBROW COLOUR WITH NO EYEBROW IS NOT SHOWN. It sits in the
    // HEADLINE panel, which `syncStyleBar()` does not walk -- a style change
    // hides that whole panel instead -- so this one may write `hidden`
    // directly where the gradient's two sliders need `data-off`.
    const eyeGroup = document.querySelector('.ctl-eyebrow');
    if (eyeGroup) eyeGroup.hidden = !shown.eyebrow;
    const on = inkResolved();
    [...inkRow.children].forEach((b) => {
      const is = b.dataset.ink === on;
      b.classList.toggle('active', is);
      b.setAttribute('aria-pressed', String(is));
    });
    [...eyebrowRow.children].forEach((b) => {
      const is = b.dataset.ink === (eyebrowInk === null ? 'auto' : eyebrowInk);
      b.classList.toggle('active', is);
      b.setAttribute('aria-pressed', String(is));
      if (b.dataset.ink === 'auto') b.style.setProperty('--ink', on);
    });
  }

  // A CLICK PINS, and the pin holds until the BACKGROUND OR THE COMPOSITION
  // changes -- `releasePicks()` below is the one place that happens, and the
  // brief's section 4 is the list it is built from. Ordinary editing and
  // ordinary re-rendering never clear it.
  function setInk(hex) {
    const found = TEXT_INKS.find((c) => c.hex === hex);
    if (!found) return;
    ink = found.hex;
    syncInkRows();
    syncInkVars();
    render();
  }

  // null returns the eyebrow to automatic.
  function setEyebrowInk(hex) {
    if (hex !== null && !EYEBROW_INKS.some((c) => c.hex === hex)) return;
    eyebrowInk = hex;
    syncInkRows();
    syncInkVars();
    render();
  }

  // The overlay's caret and placeholder follow the canvas fill, per block:
  // the stage carries the body colour and the eyebrow overrides it on itself,
  // so each caret is the colour of the type it is sitting in.
  function syncInkVars() {
    const dim = (c) => `color-mix(in srgb, ${c} 55%, transparent)`;
    // The caret, the placeholder and the selection are the colour the canvas
    // ACTUALLY draws, so an automatic card's editing chrome follows its
    // background exactly as its type does.
    const body = inkResolved();
    stage.style.setProperty('--card-ink', body);
    stage.style.setProperty('--card-ink-dim', dim(body));
    EDIT.eyebrow.style.setProperty('--card-ink', eyebrowResolved());
    EDIT.eyebrow.style.setProperty('--card-ink-dim', dim(eyebrowResolved()));
    // A meme caption is charcoal on its own white or yellow strip, never the
    // card's ink -- which a meme card leaves at White. Without this the
    // caret, the placeholder and the selection are all white on white, and
    // the writer has nothing at all to show where they are typing. The
    // caret is the one thing they can see of the overlay, so it follows the
    // colour the canvas ACTUALLY fills, per block, exactly as the eyebrow's
    // does.
    MEME_EDIT.forEach((el, i) => {
      if (!el) return;
      // Per block, because the strips may now differ from one another.
      const hex = memeBoxInk(memeBoxOf(memeCaps[i] || {}).hex);
      el.style.setProperty('--card-ink', hex);
      el.style.setProperty('--card-ink-dim', dim(hex));
    });
    // AND THE SAME FOR THE COMMERCIAL BREAK'S THREE BLOCKS, which this was
    // missing: that card leaves `ink` at White, so its headline -- charcoal
    // on a WHITE box -- had a white caret, a white placeholder, a white
    // selection and white rings, and the writer had nothing at all to show
    // where they were typing or what they had selected. Each block takes
    // the colour the canvas ACTUALLY fills, read off the layout's own
    // `inkHex` so there is one source rather than a second list.
    // AND THE RINGS FOLLOW THE BOX. `--card-ink` covers the caret, the
    // placeholder and the selection; the hover and focus rings come from
    // CSS and are the white ones, which vanish on the Coral preset's YELLOW
    // box. `.on-light` is the charcoal set `#edCbHead` already carries on
    // its white box, and which of the two a block takes is DERIVED with
    // memeBoxInk() -- the same "whichever reads better on the fill the
    // canvas actually paints" the meme caption uses -- so no list of
    // presets can go stale here.
    const inks = cbInks();
    const onLight = memeBoxInk(cbPreset().box) === MEME_INK;
    Object.keys(inks).forEach((k) => {
      const el = EDIT[k];
      if (!el) return;
      el.style.setProperty('--card-ink', inks[k]);
      el.style.setProperty('--card-ink-dim', dim(inks[k]));
      // FOUR BLOCKS SIT ON A WHITE BOX under every preset -- the Title
      // card's headline, the Quote card's quote and BOTH of the Discussion
      // card's -- so they keep the class the markup gives them and only the
      // blocks on the COLOURED box follow it. Toggling one would turn its
      // charcoal rings off on the presets whose box is dark, over a box
      // that is still white.
      if (!ON_WHITE.has(k)) el.classList.toggle('on-light', onLight);
    });
  }

  // Relative luminance and the WCAG ratio, on the sRGB values actually drawn.
  function relLum([r, g, b]) {
    const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(a, b) {
    const l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function hexRGB(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }

  // What the type will sit on, read off the frame as it stands before the
  // type is drawn. A 60x75 thumbnail of the card costs one drawImage and one
  // 18KB read, where sampling the full-size band would copy megabytes a
  // keystroke -- and the average is the same either way.
  // What the last render measured. Kept rather than recomputed on demand,
  // because the only moment the backdrop can be read is before the type goes
  // on it -- ask afterwards and the type is part of its own backdrop, which
  // reads high for dark ink and low for light ink.
  let lastInkRatio = null;
  let lastInkRows = null;

  // THE BACKDROP IS SAMPLED AT A FIFTH, not a twentieth. At 60x75 the
  // Commercial Break quote card's eyebrow -- a 95px band whose foot overlaps
  // the white quote box -- covered three cells, one of them mostly that box,
  // and white-on-coral read 1.2:1 against its true 2.7. Five times the
  // resolution is 72k pixels rather than 4.5k, which is still well inside a
  // keystroke, and it draws nothing, so no card's pixels move.
  const BACKDROP_SCALE = 5;
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = W / BACKDROP_SCALE; backdropCanvas.height = H / BACKDROP_SCALE;
  const backdropCtx = backdropCanvas.getContext('2d', { willReadFrequently: true });

  // Two colours can be in play, so each is judged against the backdrop under
  // the blocks it actually paints: the body against headline and dek, the
  // eyebrow against its own line.
  // What the note calls a block. Keyed by the block's own name, so a card
  // with two blocks in two colours names the one that is hard to read
  // rather than lumping both under "the headline".
  const INK_LABELS = {
    eyebrow: 'The eyebrow', headline: 'The headline', dek: 'The dek',
    quote: 'The quote', source: 'The source', caption: 'The caption',
    textHead: 'The headline', body: 'The body',
    cbEyebrow: 'The eyebrow', cbTitle: 'The name', cbHead: 'The headline',
    cbqEyebrow: 'The eyebrow', cbqQuote: 'The quote',
    cbdHead: 'The discussion text', cbdCta: 'The call to action',
  };
  function blockLabel(name, what) {
    return INK_LABELS[name]
      || (what === 'eyebrow' ? 'The eyebrow' : isQuote() ? 'The quote' : 'The headline');
  }

  /* ---------- the lockup judges itself over a photograph ---------- */

  // EACH LOCKUP'S OWN INK, measured off the artwork rather than written
  // down, so a resupplied file is answered correctly instead of against a
  // stale constant -- the same reason `build-logos.py` prints the Food
  // marks' inks. Both committed files are flat (white is 255,255,255 over
  // all 37,659 of its inked pixels and black is 0,0,0 over 37,296), but the
  // average is weighted BY ALPHA so a mark with colour in it, or one scaled
  // with soft edges, is still read correctly.
  // Memoised per key: this runs once per lockup, never per render.
  const logoInks = {};
  function logoInk(key) {
    if (logoInks[key]) return logoInks[key];
    const img = logoImgs[key];
    if (!img || !img.complete || !img.naturalWidth) return null;
    const c = document.createElement('canvas');
    c.width = 72; c.height = 10;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, c.width, c.height);
    const d = cx.getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < d.length; i += 4) {
      const w = d[i + 3];
      r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w;
    }
    if (!a) return null;
    logoInks[key] = [r / a, g / a, b / a];
    return logoInks[key];
  }

  // IS THERE A PHOTOGRAPH BEHIND THE MARK -- the whole gate, and the reason
  // every default card's pixels are untouched BY CONSTRUCTION rather than by
  // a threshold that happens to clear them. Measured on the cards as they
  // ship, the true backdrop under the mark puts white at 3.95:1 on a
  // headline card (against black's 4.13) and at 1.24:1 on a meme card -- so
  // "whichever reads better" would flip the headline default by a margin of
  // 0.18 and a 3:1 bar would flip the meme card's approved white. With no
  // picture there the card is on its own approved flat ground and NOTHING is
  // judged; with one there is no approved answer to preserve, so the honest
  // rule applies and no threshold is invented anywhere.
  function photoBehindLogo(l) {
    if (isMeme()) {
      const box = logoMarkRect(l);
      return memeRects().some((r, i) => {
        const p = memePanels[i];
        if (!p || !p.img) return false;
        return !(box.x1 <= r.x || box.x0 >= r.x + r.w
              || box.y1 <= r.y || box.y0 >= r.y + r.h);
      });
    }
    // The background image is full-bleed, so it is under the mark wherever
    // the mark is -- and so is a CHOSEN BACKGROUND COLOUR, which the brief's
    // section 7 asks for in the same words as the type: the lockup follows
    // the same automatic contrast. `bgChosen()` is the one predicate both
    // read, so the mark and the type can never be judged against different
    // ideas of what the backdrop is.
    return bgChosen();
  }

  // Taken at the SAME MOMENT the contrast note is, and for the same reason:
  // the photograph, the gradient and any plate are on the canvas and the
  // type is not. The mark itself is painted ~40 lines later in this very
  // render, so one pass decides and draws -- and nothing behind the mark
  // depends on the mark, so there is no feedback loop to settle.
  // My own first probe read the headline card at 1.82:1 by sampling AFTER
  // the mark was drawn, which is the white artwork measured against itself.
  function judgeLogo(l) {
    logoAuto = null;
    // Pinned by the writer, or a brand with one lockup: nothing to decide.
    if (logoKey || LOGOS.length < 2) return;
    if (!photoBehindLogo(l)) return;
    // THE BRAND'S OWN PAIR, not the literals: `LOGOS[0]` is the primary --
    // the mark the reference design uses -- and `LOGOS[1]` the alternate it
    // may flip to. This card's LOGOS is [white, black], so for it these two
    // lines ARE the two they replaced; Jenna & Sheinelle's is [white,
    // colour]. `logoInk()` measures each FILE's own ink, alpha-weighted, so
    // a multi-colour mark needs no case of its own: the colour lockup comes
    // back rgb(186, 94, 114), the brand's own Rose.
    const primary = LOGOS[0].key, alt = LOGOS[1].key;
    const white = logoInk(primary), black = logoInk(alt);
    if (!white || !black) return;
    const box = logoMarkRect(l);
    const bw = backdropCanvas.width, bh = backdropCanvas.height;
    backdropCtx.clearRect(0, 0, bw, bh);
    backdropCtx.drawImage(canvas, 0, 0, bw, bh);
    const x0 = Math.max(0, Math.floor(box.x0 / W * bw));
    const x1 = Math.min(bw - 1, Math.ceil(box.x1 / W * bw));
    const y0 = Math.max(0, Math.floor(box.y0 / H * bh));
    const y1 = Math.min(bh - 1, Math.ceil(box.y1 / H * bh));
    if (x1 < x0 || y1 < y0) return;
    const d = backdropCtx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    if (!n) return;
    const back = [r / n, g / n, b / n];
    // THE MARK FLIPS WHEN WHITE CANNOT BE READ, not merely when black would
    // read better -- and the difference is the whole behaviour, measured
    // rather than argued. Across flat photographs from black to white:
    //
    //   scrim ON   the backdrop under the mark barely moves, rgb(83,95,104)
    //              to rgb(121,133,142), because the scrim is what is really
    //              there. White never falls below **3.76:1** even over a
    //              PURE WHITE picture -- yet "whichever reads better" still
    //              flipped from photo 190 up, swapping the mark on a card
    //              whose type above it is all white and reads perfectly.
    //   scrim OFF  white is **1.00:1** over white, 1.67 at 200 and 2.32 at
    //              170 -- the case this feature exists for -- and crosses
    //              the bar at about 150.
    //
    // So the test is white's own ratio against `INK_MIN_CONTRAST`, the 3:1
    // this card already judges its type by (WCAG's bar for large text, which
    // this mark is) rather than a number invented here. Black must also BEAT
    // white, or a mid grey where neither reads would flip for nothing.
    const w = contrast(white, back), k = contrast(black, back);
    logoAuto = (w < INK_MIN_CONTRAST && k > w) ? alt : primary;
  }

  // THE TYPE PICKS ITS OWN COLOUR, on the same sample and at the same moment
  // the lockup does. Gated on `bgChosen()` -- see its own note: the default
  // cards draw white at 2.29:1 and 2.42:1 over their approved ground and
  // scrim, so judging them would turn both charcoal and change the reference
  // design. With no chosen background nothing is judged and `inkFallback()`
  // stands.
  //
  // MULTIPLE POINTS ACROSS THE TEXT AREA, not one average of the picture:
  // `textBoxes()` is per LINE, so each line is sampled on its own and a
  // candidate is scored by its WORST line. A photograph that is light at the
  // top and dark at the foot is then answered by the line that reads worst
  // rather than by a mean that hides it -- and because the score is one
  // number for the whole group, the colour can never alternate between lines
  // or between words.
  function judgeInk(l) {
    inkAuto = null;
    if (ink || !bgChosen()) return;          // pinned, or nothing chosen
    // The meme and Commercial Break blocks carry their own `inkHex` and do
    // not read the card's colour at all.
    if (isMeme() || isCbCard()) return;
    // Only the blocks this colour actually paints. A Blue or Red eyebrow is
    // excluded, so an override can never drag the body's decision.
    const boxes = textBoxes(l).filter((b) => !b.inkHex
      && !(b.ink === 'eyebrow' && eyebrowInk));
    if (!boxes.length) return;
    const bw = backdropCanvas.width, bh = backdropCanvas.height;
    backdropCtx.clearRect(0, 0, bw, bh);
    backdropCtx.drawImage(canvas, 0, 0, bw, bh);
    const d = backdropCtx.getImageData(0, 0, bw, bh).data;
    const means = [];
    for (const box of boxes) {
      const x0 = Math.max(0, Math.floor(box.x0 / W * bw));
      const x1 = Math.min(bw - 1, Math.ceil(box.x1 / W * bw));
      const y0 = Math.max(0, Math.floor(box.y0 / H * bh));
      const y1 = Math.min(bh - 1, Math.ceil(box.y1 / H * bh));
      if (x1 < x0 || y1 < y0) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * bw + x) * 4;
        r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      }
      if (n) means.push([r / n, g / n, b / n]);
    }
    if (!means.length) return;
    const worst = (hex) => {
      const rgb = hexRGB(hex);
      return means.reduce((lo, m) => Math.min(lo, contrast(rgb, m)), Infinity);
    };
    const white = TEXT_INKS[0].hex, charcoal = TEXT_INKS[1].hex;
    const w = worst(white), k = worst(charcoal);
    // THE STRONGER OPTION WINS, and where neither clears the bar the stronger
    // is still taken -- no third colour is invented and the photograph is
    // never altered. `inkRows()` keeps the real ratios, so nothing here
    // claims a contrast it did not achieve. A tie keeps white, the card's own
    // default.
    inkAuto = w >= k ? white : charcoal;
  }

  function inkContrast(l) {
    const boxes = textBoxes(l);
    if (!boxes.length) return null;
    const bw = backdropCanvas.width, bh = backdropCanvas.height;
    backdropCtx.clearRect(0, 0, bw, bh);
    backdropCtx.drawImage(canvas, 0, 0, bw, bh);
    const d = backdropCtx.getImageData(0, 0, bw, bh).data;
    const mean = (want) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (const box of boxes) {
        if (!want(box)) continue;
        const x0 = Math.max(0, Math.floor(box.x0 / W * bw)), x1 = Math.min(bw - 1, Math.ceil(box.x1 / W * bw));
        const y0 = Math.max(0, Math.floor(box.y0 / H * bh)), y1 = Math.min(bh - 1, Math.ceil(box.y1 / H * bh));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = (y * bw + x) * 4;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
      }
      return n ? [r / n, g / n, b / n] : null;
    };
    // GROUPED BY THE COLOUR EACH BLOCK IS ACTUALLY DRAWN IN, which is the
    // whole of the fix. It used to judge `ink` -- the CARD's colour -- for
    // every box marked `body`, and a Commercial Break card leaves that at
    // White while drawing its quote in charcoal on a white box. Measured,
    // that read 1.2:1 and opened every Quote card with a warning about
    // type that is in fact 11:1. The Title card's own 7.4:1 was the same
    // wrong foreground passing by luck.
    const groups = new Map();
    for (const b of boxes) {
      const hex = b.inkHex || (b.ink === 'eyebrow' ? eyebrowResolved() : inkResolved());
      if (!groups.has(hex)) groups.set(hex, { hex, what: b.ink, block: b.block });
    }
    const out = [];
    for (const g of groups.values()) {
      const back = mean((b) => (b.inkHex || (b.ink === 'eyebrow' ? eyebrowResolved() : inkResolved())) === g.hex);
      if (!back) continue;
      out.push({ what: g.what, hex: g.hex, label: blockLabel(g.block, g.what),
                 ratio: contrast(hexRGB(g.hex), back) });
    }
    if (!out.length) return null;
    out.sort((a, b2) => a.ratio - b2.ratio);
    return out;
  }

  // Advisory only. Colour, gradient and placement never move each other --
  // this just says when the combination is hard to read, and says nothing at
  // all on the white default, which is the case the gradient is built for.
  // White is a special case, and measurement is why. The scrim exists FOR
  // white, and the reference design puts white over the thin upper part of
  // it at 1.6-1.8:1 -- so judging white at 3:1 with the gradient on would
  // open the tool with a warning about the design itself, which is the one
  // thing a checker must never do. With no scrim behind it, though, white
  // has nothing working for it and is judged like any other colour: that is
  // the genuinely unreadable case -- centred text, or the gradient off, over
  // a bright photo -- and the one this note used to miss entirely.
  function judged(colour) {
    // A COLOUR THE WRITER DID NOT CHOOSE IS NOT JUDGED, which is the same
    // rule the white-over-the-gradient exemption rests on: a checker must
    // never open the tool with a warning about the approved design itself.
    // Every colour on a Commercial Break card is the preset's -- three
    // approved combinations, no picker, no free colour anywhere -- and
    // measured against the fill the canvas actually paints they are white
    // on coral 2.7:1, yellow on coral 2.2:1, white on blue 7.4:1, coral on
    // yellow 2.2:1 and charcoal on white 11.6:1. Five of the six would
    // warn, and the writer has no control to answer them with.
    // The RATIOS ARE STILL COMPUTED and still on the test API, so the
    // checking the brief asks for runs and is pinned; what is suppressed is
    // nagging about a palette that is not the writer's.
    if (isCbCard()) return false;
    return colour !== TEXT_INKS[0].hex || !gradientOn();
  }

  function syncInkNote(l) {
    // A meme caption is charcoal on its own white or yellow strip, so the
    // backdrop it is judged against is the strip rather than the card. There
    // is nothing for the note to warn about and it would be measuring the
    // wrong thing if there were.
    if (isMeme()) {
      inkNote.textContent = ''; inkNote.className = 'size-note';
      lastInkRows = null; lastInkRatio = null;
      return;
    }
    const rows = inkContrast(l);
    lastInkRows = rows;
    lastInkRatio = rows ? rows[0].ratio : null;
    const bad = (rows || []).filter((r) => r.ratio < INK_MIN_CONTRAST && judged(r.hex));
    if (!bad.length) {
      inkNote.textContent = '';
      inkNote.className = 'size-note';
      return;
    }
    inkNote.className = 'size-note is-warning';
    inkNote.textContent = bad.length > 1
      ? `${bad.map((r) => r.label.replace(/^The /, '')).join(' and ')} are both low contrast `
        + `on this background (${bad.map((r) => r.ratio.toFixed(1)).join(':1 and ')}:1). `
        + 'Readable display text wants 3:1.'
      : `${bad[0].label} is low contrast on this background (${bad[0].ratio.toFixed(1)}:1). `
        + 'Readable display text wants 3:1.';
  }

  /* ---------- bubble images and controls ---------- */

  function thumbOf(img) {
    const c = document.createElement('canvas');
    c.width = 60; c.height = 60;
    const g = c.getContext('2d');
    const s = Math.max(60 / img.width, 60 / img.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 30 - img.width * s / 2, 30 - img.height * s / 2,
                img.width * s, img.height * s);
    return c.toDataURL('image/jpeg', 0.8);
  }

  function setBubbleImage(i, img) {
    const prev = bubbles[i];
    // Replacing keeps the position -- it is the composition the user chose --
    // but resets zoom and pan, because a pan computed for another image at
    // another aspect ratio means nothing in this one.
    const centre = prev ? { cx: prev.cx, cy: prev.cy } : null;
    bubbles[i] = { img, scaleMultiplier: 1, panX: 0, panY: 0, thumb: thumbOf(img),
                   cx: 0, cy: 0 };
    const place = centre || defaultCentre(i, keepOut(lastLayout));
    bubbles[i].cx = place.cx;
    bubbles[i].cy = place.cy;
    select(i);
    adjusting = false;
    buildBubbleControls();
    render();
  }

  function loadBubbleFile(i, file) {
    return decodeImage(file).then((img) => setBubbleImage(i, img), () => {});
  }

  function removeBubble(i) {
    if (!bubbles[i]) return;
    bubbles[i] = null;
    if (selected === i) { selected = -1; adjusting = false; }
    bubbleNote.textContent = '';
    buildBubbleControls();
    render();
  }

  function setBubbleZoom(i, z) {
    const b = bubbles[i];
    if (!b) return;
    b.scaleMultiplier = clamp(z, 1, MAX_ZOOM);
    syncBubbleControls();
    render();
  }

  function buildBubbleControls() {
    bubbleRow.textContent = '';
    bubbles.forEach((b, i) => {
      const slot = document.createElement('span');
      slot.className = 'bubble-slot';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bubble-btn' + (b ? ' has-image' : '');
      btn.id = `bubbleBtn${i}`;
      btn.title = b ? `Replace the photo in bubble ${i + 1}` : `Add bubble ${i + 1}`;
      btn.setAttribute('aria-label', btn.title);
      if (b) btn.style.backgroundImage = `url(${b.thumb})`;
      else btn.textContent = '+';

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.className = 'file-input';
      input.id = `file-b${i}`;
      input.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) loadBubbleFile(i, f);
        e.target.value = '';
      });
      btn.addEventListener('click', () => input.click());
      btn.addEventListener('dragover', (e) => {
        e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
        btn.classList.add('drag-over');
      });
      btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
      btn.addEventListener('drop', (e) => {
        e.preventDefault(); btn.classList.remove('drag-over');
        loadBubbleFile(i, e.dataTransfer.files && e.dataTransfer.files[0]);
      });

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'bubble-remove';
      rm.id = `bubbleRemove${i}`;
      rm.textContent = '×';
      rm.title = `Remove bubble ${i + 1}`;
      rm.setAttribute('aria-label', rm.title);
      rm.hidden = !b;
      rm.addEventListener('click', () => removeBubble(i));

      slot.appendChild(btn); slot.appendChild(input); slot.appendChild(rm);
      bubbleRow.appendChild(slot);
    });

    const zoomWrap = document.createElement('span');
    zoomWrap.className = 'bubble-zoom';
    const zl = document.createElement('label');
    zl.textContent = 'Zoom';
    zl.htmlFor = 'bubbleZoom';
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.id = 'bubbleZoom';
    zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.01';
    zoom.addEventListener('input', (e) => {
      if (selected >= 0) setBubbleZoom(selected, parseFloat(e.target.value));
    });
    zoomWrap.appendChild(zl); zoomWrap.appendChild(zoom);
    bubbleRow.appendChild(zoomWrap);
    syncBubbleControls();
  }

  // The one slider follows the selection, so two bubbles keep independent
  // zoom without a second slider wrapping the control bar to a third row.
  function syncBubbleControls() {
    const zoom = document.getElementById('bubbleZoom');
    if (!zoom) return;
    const b = selected >= 0 ? bubbles[selected] : null;
    // THE ZOOM IS NOT SHOWN UNTIL THERE IS A BUBBLE TO ZOOM, where it used
    // to sit disabled. Its wrapper rather than the slider, so the word
    // `Zoom` goes with it. It still follows the SELECTION once there is
    // one -- one slider for two bubbles -- which is why this is a hide and
    // not a removal: `disabled` still says "pick a bubble first".
    const wrap = zoom.closest('.bubble-zoom');
    if (wrap) wrap.hidden = !bubbles.some(Boolean);
    zoom.disabled = !b;
    zoom.value = String(b ? b.scaleMultiplier : 1);
    zoom.title = b ? `Zoom bubble ${selected + 1}` : 'Select a bubble to zoom its photo';
    bubbles.forEach((x, i) => {
      const btn = document.getElementById(`bubbleBtn${i}`);
      if (btn) btn.classList.toggle('is-sel', selected === i && !!x);
    });
  }

  /* ---------- controls ---------- */

  fontSelect.addEventListener('change', () => {
    // One control, two cards. A text card is set in the same two families
    // and keeps its own choice, so the select drives whichever headline is
    // on screen rather than being duplicated per style.
    if (isText()) {
      textHeadKey = fontSelect.value in TEXT_HEADS ? fontSelect.value : 'serif';
      if (textPristine && DEFAULT_TEXT_HEAD[textHeadKey]) {
        EDIT.textHead.textContent = DEFAULT_TEXT_HEAD[textHeadKey];
      }
      render();
      return;
    }
    headKey = fontSelect.value in HEAD_STYLES ? fontSelect.value : 'sans';
    if (headPristine && DEFAULT_HEAD[headKey]) EDIT.headline.textContent = DEFAULT_HEAD[headKey];
    render();
  });

  // Two independent settings, combinable; 'original' in both reproduces the
  // existing design exactly.
  // IT TAKES A GETTER AND A SETTER rather than reading `align[axis]`,
  // because the TEXT card's Place writes `textPlace` instead -- see that
  // field's own note. One click handler for all three groups, so a fourth
  // would need no new shape; and the marking goes through
  // `syncAlignButtons()` rather than this group alone, which is also what
  // keeps the two Place groups from drifting against each other.
  function wireSegmented(group, get, set) {
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-v]');
      if (!btn || btn.dataset.v === get()) return;
      set(btn.dataset.v);
      syncAlignButtons();
      // Place decides whether there is a gradient at all, so the whole
      // colour group has to be re-enabled or greyed before the repaint.
      syncGradientEnabled();
      // PLACE AND ALIGN ARE BOTH COMPOSITION CHANGES, and this one function
      // serves both axes -- which is deliberate rather than incidental. Place
      // moves the type to a different band of the picture and Align moves it
      // to a different column of it, so in both cases what is behind the type
      // is a different backdrop and a pick made for the old one is handed
      // back. Section 4 names Place; Align is the same fact on the other
      // axis, and giving the two axes different lifetimes would be two rules
      // for one idea.
      releasePicks();
      render();
    });
    [...group.querySelectorAll('button')].forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.v === get())));
  }
  if (typesetToggle) {
    typesetToggle.addEventListener('change', () => { typeset = typesetToggle.checked; render(); });
  }

  wireSegmented(alignXGroup, () => align.h, (v) => { align.h = v; });
  wireSegmented(alignYGroup, () => align.v, (v) => { align.v = v; });
  // The text card's own vertical placement, on the same handler and writing
  // its own field. The group exists only on the TODAY page, so guard it the
  // way `buildBgRow()` guards its row.
  if (textPlaceGroup) {
    wireSegmented(textPlaceGroup, () => textPlace,
      (v) => { textPlace = TEXT_PLACES.includes(v) ? v : 'top'; });
  }

  gradToggle.addEventListener('change', () => {
    shown.gradient = gradToggle.checked;
    syncGradientEnabled();
    // The scrim IS the backdrop under most of the type -- measured, it moves
    // the band under the lockup from rgb(83,95,104) to rgb(121,133,142) by
    // itself -- so switching it is a background change.
    releasePicks();
    render();
  });

  // THE FOUR APPROVED COLOURS, as swatches, built from the brand's own list
  // rather than written into the markup -- so the page cannot offer a colour
  // the engine does not know, and a brand with no list gets no control at
  // all. The container exists only on a branded page and every reference to
  // it guards on its being absent, the rule typesetToggle already follows.
  const swatchRow = document.getElementById('gradSwatches');
  if (swatchRow && SWATCHES) {
    SWATCHES.forEach((sw) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'grad-swatch';
      b.dataset.swatch = sw.key;
      b.style.background = sw.hex;
      // The name is the label: a colour chip with no text needs one, and
      // `title` alone is not reachable from the keyboard.
      b.setAttribute('aria-label', sw.name);
      b.title = sw.name;
      b.addEventListener('click', () => {
        grad.swatch = sw.key;
        syncSwatches();
        render();
      });
      swatchRow.appendChild(b);
    });
  }

  // A COLOUR CHOICE WITH ONE ANSWER IS A CONTROL THAT CAN ONLY BE WRONG, so
  // a brand that supplies a single lockup shows none -- the same reasoning
  // that took Align off the meme card. The chips themselves are built from
  // LOGOS as they always were.
  (() => {
    // `data-brand-off` rather than `hidden`, because the rail re-computes
    // every data-styles group's visibility on each style change and would
    // put a bare `hidden` back. The attribute is what it reads.
    const off = (sel, when) => {
      const g = document.querySelector(sel);
      if (g && when) { g.dataset.brandOff = '1'; g.hidden = true; }
    };
    off('.ctl-logo', LOGOS.length < 2);
    // A FONT choice with one answer, for the same reason: a brand that sets
    // its display and its body in the one family -- as Jenna & Sheinelle
    // sets everything in Neulis Neue -- has nothing to choose between, and
    // both options would name the same face.
    off('.ctl-font', SANS === SERIF);
  })();

  function syncSwatches() {
    if (!swatchRow) return;
    swatchRow.querySelectorAll('.grad-swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.swatch === grad.swatch);
    });
  }
  syncSwatches();

  // The gradient's controls mean nothing while nothing is drawn, and the
  // picked colour is kept so switching back restores exactly what was there.
  // Centred text disables the checkbox as well, because there the absence of
  // a gradient is the design and not something to be switched on; the user's
  // own on/off preference is held in shown.gradient and comes back untouched
  // on the way out of Centre.
  function syncGradientEnabled() {
    const centred = gradSide() === 'none';
    const on = gradientOn();
    gradToggle.checked = on;
    // A SUPPLIED BACKGROUND DISABLES THE WHOLE GROUP, which costs one term
    // here because `gradientOn()` already answers for the two sliders and the
    // stage class below. The writer's own preference is held in
    // `shown.gradient` and comes back untouched when a photograph does.
    gradToggle.disabled = centred || bgOn();
    colourLabel.title = bgOn()
      ? 'A background colour is shown as supplied, with no scrim over it'
      : centred ? 'Centred text is shown on the bare image' : '';
    strengthRange.disabled = !on;
    heightRange.disabled = !on;
    // AND THE TWO SLIDERS GO AWAY while the scrim is off, rather than
    // sitting there greyed: a setting that cannot apply is clutter.
    //
    // `data-off` and NOT `hidden` directly, and that is the one trap in
    // this: both groups carry `data-styles="headline quote"`, so
    // `syncStyleBar()` writes `hidden = false` over them on the next sync
    // and the sliders would come back -- which is exactly the regression
    // this repository already records for `data-brand-off`, where the Jenna
    // font control reappeared because the engine's one-shot hide was
    // overwritten. The rail ORs this attribute into its own computation, so
    // ONE reader still decides whether a group is on screen.
    offGroup('.ctl-strength', !on);
    offGroup('.ctl-height', !on);
    stage.classList.toggle('no-gradient', !on);
    document.querySelector('.grad-group').classList.toggle('is-off', !on);
  }

  // A group the ENGINE has turned off for a reason of its own -- a setting
  // that cannot apply on this card -- beside the two reasons the rail
  // already knows about (the style, and the brand).
  function offGroup(sel, off) {
    const g = document.querySelector(sel);
    if (!g) return;
    if (off) g.dataset.off = '1'; else delete g.dataset.off;
    if (off) g.hidden = true;
    else if (g.dataset.styles) g.hidden = !g.dataset.styles.split(' ').includes(cardStyle);
    else g.hidden = false;
  }

  // Strength and Height both change how dark the backdrop is under the type,
  // which is section 4's own reason for listing them.
  strengthRange.addEventListener('input', (e) => {
    grad.strength = parseFloat(e.target.value); releasePicks(); render();
  });
  heightRange.addEventListener('input', (e) => {
    grad.height = parseFloat(e.target.value); releasePicks(); render();
  });

  eyebrowToggle.addEventListener('change', () => {
    shown.eyebrow = eyebrowToggle.checked;
    if (shown.eyebrow) EDIT.eyebrow.focus();
    render();
  });
  dekToggle.addEventListener('change', () => {
    shown.dek = dekToggle.checked;
    if (shown.dek) EDIT.dek.focus();
    render();
  });

  // The quote card's Show group. Same shape as the headline's, one per block.
  const QUOTE_TOGGLES = [
    ['quoteToggle', 'quote'],
    ['sourceToggle', 'source'],
    ['captionToggle', 'caption'],
  ].map(([id, key]) => [document.getElementById(id), key]);

  QUOTE_TOGGLES.forEach(([el, key]) => {
    if (!el) return;
    el.addEventListener('change', () => {
      shown[key] = el.checked;
      if (shown[key] && EDIT[key]) EDIT[key].focus();
      render();
    });
  });

  // The select shows the font of the card that is on screen.
  function syncFontSelect() {
    fontSelect.value = isText() ? textHeadKey : headKey;
  }

  function syncListSelect() {
    if (listSelect) listSelect.value = listStyle;
  }

  // The alignment buttons, from the state rather than from the click that
  // changed it: the list select moves Align too, so there are several
  // callers. THE TEXT CARD'S PLACE IS MARKED HERE TOO, which is what keeps
  // the two Place groups in step with each other and leaves one place a
  // button is ever marked from state. It reads `textPlace`, not `align.v`.
  function syncAlignButtons() {
    [[alignXGroup, () => align.h], [alignYGroup, () => align.v],
     [textPlaceGroup, () => textPlace]].forEach(([group, get]) => {
      if (!group) return;
      [...group.querySelectorAll('button')].forEach((b) => {
        const on = b.dataset.v === get();
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    });
  }

  function setListStyle(key) {
    const next = LIST_STYLES.includes(key) ? key : 'plain';
    if (next === listStyle) return;
    listStyle = next;
    syncListSelect();
    // A marker hangs off a fixed left edge, so a list is left-aligned copy.
    // The card is put on Left rather than the body quietly disagreeing with
    // the control: the writer sees which alignment they are on, and can put
    // it back.
    if (listOn() && align.h !== 'left') { align.h = 'left'; syncAlignButtons(); }
    render();
  }

  if (listSelect) {
    listSelect.addEventListener('change', () => setListStyle(listSelect.value));
  }

  function syncQuoteToggles() {
    QUOTE_TOGGLES.forEach(([el, key]) => { if (el) el.checked = shown[key]; });
  }

  // The text card's, in the same shape again: both of its blocks are
  // optional, and a card may be a headline alone or body copy alone.
  const TEXT_TOGGLES = [
    ['textHeadToggle', 'textHead'],
    ['bodyToggle', 'body'],
  ].map(([id, key]) => [document.getElementById(id), key]);

  TEXT_TOGGLES.forEach(([el, key]) => {
    if (!el) return;
    el.addEventListener('change', () => {
      shown[key] = el.checked;
      if (shown[key] && EDIT[key]) EDIT[key].focus();
      render();
    });
  });

  function syncTextToggles() {
    TEXT_TOGGLES.forEach(([el, key]) => { if (el) el.checked = shown[key]; });
  }

  // Typing never rewrites the editable's own content, so the caret is never
  // disturbed; render only reads from it and repaints the canvas beneath.
  // Once the headline has been typed into, it is the user's copy.
  EDIT.headline.addEventListener('input', () => { headPristine = false; });
  EDIT.textHead.addEventListener('input', () => { textPristine = false; });
  // The meme template's own copy is swapped when the ARRANGEMENT changes, so
  // the moment any caption is typed into, every one of them is the writer's.
  MEME_EDIT.forEach((el) => {
    if (el) el.addEventListener('input', () => { memePristine = false; });
  });

  Object.values(EDIT).forEach((el) => {
    el.addEventListener('input', () => {
      if (el.dataset.rich) {
        // Where the caret was BEFORE the tidy-up, in case the surgery takes
        // the selection with it. Moving nodes keeps a live Range valid, so
        // this is a fallback rather than the normal path -- and restoring a
        // caret that is still there would collapse a selection for nothing.
        const before = caretOffset(el);
        if (sanitiseRich(el) && caretOffset(el) === null && before !== null) {
          setCaretOffset(el, before);
        }
      }
      // The model follows the edit BEFORE the render that reads it: the
      // overlay is what changed, and `clean` is what the canvas lays out.
      syncBreakModel(el);
      textRefused = false;
      refusedCause = null;
      imgRefused = false;
      render();
      // The floor above the lockup is HARD: typing, a break or a paste that
      // would cross it is refused, rather than the type being shrunk past
      // its approved minimum or the copy drawn over the mark. Deleting can
      // only make the block shorter, so it always passes -- the writer can
      // always edit their way back out.
      if (guardedStyle() && lastLayout && lastLayout.overflow && refuseEdit()) {
        textRefused = true;
        // Read off the layout that was REFUSED, before the repaint below
        // puts the fitting one back and `lastLayout` becomes that instead.
        refusedCause = lastLayout.overflowWhere
          ? { where: lastLayout.overflowWhere, arrow: !!lastLayout.arrowHeld } : null;
        render();
      }
    });
    el.addEventListener('focus', () => {
      lastEdited = el;
      stage.classList.add('is-editing');
      // The caption being edited stands its drag rect down, and the Caption
      // controls follow whichever one that is.
      if (isMeme()) { syncMemeLayer(); syncMemeControls(); }
    });
    el.addEventListener('blur', () => {
      stage.classList.remove('is-editing');
      // Commit: while focused the canvas shows exactly what was typed, so the
      // caret can track it. Tidy the stray whitespace once, on the way out.
      // The punctuation tidy is an ordinary edit as far as the model is
      // concerned -- a splice, not a reseed, because the overlay still holds
      // the canvas's soft breaks at this moment and a reseed would read them
      // as the writer's.
      smartRich(el);
      commitQuoteMarks(el);
      syncBreakModel(el);
      stage.classList.remove('is-editing');
      render();
    });
    // Plain text, always: markup from a CMS or a word processor is never
    // pasted in, whatever it carries.
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const raw = (e.clipboardData || window.clipboardData).getData('text');
      if (!el.dataset.paras) {
        // A BLOCK THAT TAKES THE WRITER'S OWN BREAKS keeps the ones the
        // paste carries, because a break in pasted copy is the writer's
        // intent arriving by another route -- and the invariant this
        // repository holds wrapping to is that the same content and the
        // same intentional breaks give the same lines however they were
        // ENTERED. Runs of blank lines collapse to one break, because a
        // block with no paragraphs has nothing a blank line could mean.
        // It goes in through insertBreak(), the same primitive the Enter
        // key uses, so the break and the space it stands in for are
        // handled in one place.
        if (el.dataset.breaks) {
          const pieces = smartText(raw.replace(/\r\n?/g, '\n')
            .replace(/[^\S\n]+/g, ' ')
            .replace(/ *\n+ */g, '\n')
            .trim()).split('\n');
          pieces.forEach((line, i) => {
            if (i) insertBreak(el);
            if (line) document.execCommand('insertText', false, line);
          });
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        // A newline here would be a line break the canvas never chose, so
        // the whitespace collapses to single spaces.
        document.execCommand('insertText', false, smartText(raw.replace(/\s+/g, ' ')));
        return;
      }
      // A block that takes paragraphs keeps the paste's OWN structure: a
      // blank line between two pieces of copy is a paragraph, a single
      // newline inside one is a line break the writer put there. Horizontal
      // runs of whitespace collapse; the newlines do not.
      // An empty block has no paragraph yet, and the breaks and splits below
      // work inside one. Give it the same empty paragraph a split would.
      if (!el.querySelector(':scope > div, :scope > p')) {
        el.innerHTML = '<div><br></div>';
        const pos = document.createRange();
        pos.setStart(el.firstChild, 0);
        pos.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(pos);
      }
      const text = smartText(raw.replace(/\r\n?/g, '\n')
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .trim());
      text.split(/\n{2,}/).forEach((chunk, i) => {
        if (i) splitParagraph(el);
        chunk.split('\n').forEach((line, j) => {
          if (j) insertBreak(el);
          if (line) document.execCommand('insertText', false, line);
        });
      });
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // Enter belongs to this editor, not to the browser. One press is a SOFT
    // LINE BREAK -- the next line, at the ordinary line height. A second
    // press promotes that break to a PARAGRAPH, with the gap and without the
    // blank line the browser would otherwise leave behind. Shift+Enter is
    // always a soft break, and Enter where there is nothing to break -- the
    // start of a paragraph, or an empty block -- does nothing at all, which
    // is what keeps empty lines out of the card.
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        // A BLOCK THAT TAKES THE WRITER'S OWN BREAKS. One kind of break
        // here, so Shift makes no difference, and the guard is the text
        // card's own: nothing to break at the start of the block or beside
        // a break already there, which is what keeps an empty line off the
        // card however hard the key is hit.
        if (!el.dataset.paras && el.dataset.breaks) {
          // THE BREAK MAY ALREADY BE ON SCREEN. A caret against a newline
          // the canvas wrote asks for the break that is already drawn, so
          // that one becomes the writer's rather than a second being put
          // beside it -- see `promoteSoftBreak()`, which is where the
          // measured fault is recorded.
          if (promoteSoftBreak(el)) {
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
          const at = charBefore(el);
          if (at === null || at === '' || at === '\n') return;
          // ENTER ABSORBS THE SPACE IT STANDS IN FOR, which is the Food
          // engine's rule and here is the same measured reason: the white
          // box is sized to the line's own ADVANCE, so a trailing space
          // would draw a box wider than the ink inside it. `eatSpaceBack()`
          // is also what makes Enter and Backspace exact inverses.
          //
          // ON EITHER SIDE OF THE CARET, because a writer putting it at the
          // end of a word is asking for the same break as one putting it
          // after the space -- see `eatSpaceForward()` for what the backward
          // half alone left behind.
          if (at === ' ') eatSpaceBack(el);
          else if (charAfter(el) === ' ') eatSpaceForward(el);
          if (insertBreak(el)) el.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        if (!el.dataset.paras) return;
        const prev = charBefore(el);
        if (prev === null) return;
        const typed = () => el.dispatchEvent(new Event('input', { bubbles: true }));
        if (e.shiftKey) { if (insertBreak(el)) typed(); return; }
        if (prev === '') return;
        // In a LIST a paragraph is an item, so Enter starts the next one
        // and Shift+Enter breaks the line inside this one -- the mapping
        // every list editor uses. The guard above still holds, so Enter at
        // an item's start or in an empty one does nothing and the key
        // cannot make an empty bullet however hard it is hit.
        if (listOn() && el === EDIT.body) { if (splitParagraph(el)) typed(); return; }
        if (prev === '\n') {
          document.execCommand('delete');      // the soft break it replaces
          if (splitParagraph(el)) typed();
          return;
        }
        if (insertBreak(el)) typed();
        return;
      }
      // AND BACKSPACE PUTS THE SPACE BACK, but only over the writer's OWN
      // break. The model is what tells the two apart, which is the whole
      // reason it exists: at the same index the display holds a newline
      // either way, while `clean` holds one only where the writer typed it.
      //   HARD -- the break is content, so taking it out restores the space
      //   Enter absorbed, which makes the two keys exact inverses.
      //   SOFT -- the break is the canvas's, so the browser's own Backspace
      //   is already right: it deletes the character before the caret, and
      //   the splice turns that into deleting the SPACE from the model,
      //   joining the words the way any editor does at a wrapped line.
      // Intercepting both was wrong: over a soft break it wrote a space
      // where the model already had one, so the key did nothing at all.
      if (e.key === 'Backspace' && !e.shiftKey && !el.dataset.paras
          && el.dataset.breaks && charBefore(el) === '\n') {
        const m = breakModel(el);
        const at = caretOffset(el);
        if (at !== null && m.clean[at - 1] === '\n') {
          e.preventDefault();
          eatSpaceBack(el, ' ');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
      }
      // Reordering, where an editor keeps it: on the keyboard, so the
      // toolbar stays the compact one the brief asks for. The item moves
      // with the caret in it, and the numbering follows because a number
      // is drawn from position rather than stored.
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')
          && el === EDIT.body && el.dataset.paras) {
        e.preventDefault();
        moveItem(e.key === 'ArrowUp' ? -1 : 1);
        return;
      }
      // Chrome's own Cmd/Ctrl+B and I write the same <b> and <i> the buttons
      // do -- styleWithCSS is off -- so the shortcuts work without being
      // implemented here. They are only stopped where the face cannot follow.
      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'b' || k === 'i') {
          const allow = emphasisAllowed();
          if (k === 'b' ? !allow.bold : !allow.italic) e.preventDefault();
        }
      }
    });
  });

  function clientToCanvas(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: (cx - r.left) * (canvas.width / r.width), y: (cy - r.top) * (canvas.height / r.height) };
  }

  canvas.addEventListener('pointerdown', (e) => {
    // A MEME PANEL IS SELECTED AND PANNED FROM THE CANVAS, which sits BELOW
    // the editable layer. Its own rect in the overlay is chrome and takes no
    // pointer: a panel covers its caption, so a hit target there swallowed
    // every click meant for the words -- the caption could not be reached at
    // all. Here the editable gets its clicks first and whatever it does not
    // want falls through to the panel, which is the right order.
    if (isMeme()) {
      const c = clientToCanvas(e.clientX, e.clientY);
      const at = memePanelAt(c.x, c.y);
      if (at >= 0) onMemePanelDown(at, e);
      return;
    }
    // THE COMMERCIAL CARD'S PICTURE IS CROPPED IN PLACE. The frame is the
    // card's composition and never moves; a drag inside it pans the
    // photograph, which is the meme panel's rule and the Cover card's
    // before it. `panBy()` clamps to the overflow of the bbox it is handed,
    // so the picture cannot leave its frame by construction rather than by
    // a check that could be forgotten.
    if (isCbCard()) {
      const c = clientToCanvas(e.clientX, e.clientY);
      const l = chooseLayout();
      // TWO PANNABLE RECTS on a quote card, and the INSET is tested first
      // because it is drawn over the well: the topmost picture under the
      // pointer is the one the hand reaches, which is what the overlay's
      // own hit order already means everywhere else in this engine.
      const pick = [];
      if (isCbQuote() && l.inset && !l.insetHeld && cbqInset && cbqInset.img) {
        const i = l.inset;
        pick.push([cbqInset, { minX: i.x + CBQ_INSET_BORDER, maxX: i.x + i.w - CBQ_INSET_BORDER,
                               minY: i.y + CBQ_INSET_BORDER, maxY: i.y + i.h - CBQ_INSET_BORDER }]);
      }
      if (cbPhoto && cbPhoto.img) {
        const r = l.well;
        pick.push([cbPhoto, { minX: r.x, maxX: r.x + r.w, minY: r.y, maxY: r.y + r.h }]);
      }
      for (const [rec, bbox] of pick) {
        if (c.x < bbox.minX || c.x > bbox.maxX || c.y < bbox.minY || c.y > bbox.maxY) continue;
        dragState = { startX: c.x, startY: c.y,
                      startPanX: rec.panX, startPanY: rec.panY,
                      panel: rec, bbox };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      return;
    }
    if (!photo || !photo.img) return;
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    dragState = { startX: x, startY: y, startPanX: photo.panX, startPanY: photo.panY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragState && dragState.panel) {
      const c = clientToCanvas(e.clientX, e.clientY);
      panBy(dragState.panel, dragState.bbox,
            c.x - dragState.startX, c.y - dragState.startY,
            dragState.startPanX, dragState.startPanY);
      render();
      return;
    }
    if (!dragState || !photo) return;
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    photo.panX = (dragState.startPanX * W + (x - dragState.startX)) / W;
    photo.panY = (dragState.startPanY * H + (y - dragState.startY)) / H;
    // A pan is a background change, and it is released on every move rather
    // than on release: the type follows the picture live as the writer drags
    // a bright part of it under the headline.
    releasePicks();
    render();
  });
  function endDrag(e) {
    if (dragState && e && e.pointerId !== undefined) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
    dragState = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Which panel the pointer is over, for the drop. One function, read by the
  // hover feedback and by the drop itself, so the panel the wash named is
  // always the panel the file lands in.
  function memePanelAt(x, y) {
    const rects = memeRects();
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }

  // A FILE DROPPED ON THE CARD IS HANDLED ON THE STAGE, not on the canvas,
  // and that is a bug fix rather than tidying. The overlay's rects --
  // the meme panels, an inset image's frame, a bubble, a checkbox -- sit
  // ABOVE the canvas and are not descendants of it, so a dragover over any
  // of them never reached a listener bound to the canvas. Nothing called
  // preventDefault(), so the browser handled the drop itself and NAVIGATED
  // THE PAGE TO THE IMAGE, taking the workspace and every unsaved card with
  // it -- the exact trap the Food engine already records. Measured before
  // the move: over a meme panel and over a headline card's inset frame the
  // event came back defaultPrevented === false.
  //
  // The stage contains the canvas, the editable layer and the overlay, so
  // the event reaches this handler wherever over the card it lands and
  // whatever is drawn on top. clientToCanvas() works from any client
  // coordinate, so the per-panel targeting is unchanged.
  stage.addEventListener('dragover', (e) => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    let changed = !fileDragOver;
    fileDragOver = true;
    if (isMeme()) {
      const c = clientToCanvas(e.clientX, e.clientY);
      const at = memePanelAt(c.x, c.y);
      if (at !== memeDropAt) { memeDropAt = at; changed = true; }
    }
    // dragover fires continuously, so a repaint is spent only when the
    // pointer actually crosses from one panel to another.
    if (changed) render();
  });
  // On the stage this also fires when the pointer crosses between the
  // stage's OWN children -- the canvas to the overlay and back -- which
  // would blink the highlight off and on. Only a pointer that has really
  // left the card counts.
  stage.addEventListener('dragleave', (e) => {
    if (!fileDragOver) return;
    if (e.relatedTarget && stage.contains(e.relatedTarget)) return;
    fileDragOver = false; memeDropAt = -1; render();
  });
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    fileDragOver = false;
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (isMeme()) {
      const c = clientToCanvas(e.clientX, e.clientY);
      const at = memePanelAt(c.x, c.y);
      memeDropAt = -1;
      if (at >= 0 && file) loadMemeFile(at, file);
      else render();
      return;
    }
    // A COMMERCIAL BREAK CARD HAS NO FULL-BLEED `photo`, so a file dropped on
    // one went into a field the layout never reads and nothing happened --
    // the dragover wash said a drop would land and then it did not. The drop
    // goes to the picture under the pointer, which on a quote card is the
    // INSET inside its frame and the well everywhere else: the same order
    // the pan already uses, for the same reason.
    if (isCbCard() && file) {
      const c = clientToCanvas(e.clientX, e.clientY);
      const i = chooseLayout().inset;
      if (isCbQuote() && i && !chooseLayout().insetHeld
          && c.x >= i.x && c.x <= i.x + i.w && c.y >= i.y && c.y <= i.y + i.h) {
        decodeImage(file).then(setCbqInset).catch(() => {});
      } else {
        decodeImage(file).then(setCbPhoto).catch(() => {});
      }
      render();
      return;
    }
    loadFile(file);
    render();
  });


  /* THE EXPORT DIALOG. The filename and the download moved off the canvas
     column into a native <dialog> opened from the header, which is what
     gave the card its height back. Everything about the export itself is
     unchanged -- the same handler, the same sanitising, the same quality --
     so this is where the dialog is OPENED and CLOSED and nowhere else.
     Opening it downloads nothing: the writer confirms the name first. */
  // Only the modal, and only to close it: the button and Cancel belong to
  // export-ui.js now.
  const exportModal = document.getElementById('exportModal');
  // The dialog's own behaviour -- opening, closing, Enter, and the date
  // prefilled with the caret in front of it -- is `assets/export-ui.js`,
  // shared with every other tool in the toolbox. It binds by id, so the
  // download handler below is untouched and still owns what is written.
  //
  // `closeOnDownload` is NOT passed: the handler below can decline to write
  // a file (the confirm about copy that is not on the card), so it closes
  // the dialog itself, after that guard.
  if (window.ExportUI) window.ExportUI.wire();

  downloadBtn.addEventListener('click', async () => {
    // THE FILE IS NEVER WRITTEN BEFORE THE FACES ARE IN. The first render is
    // already gated on this, so by the time anyone can reach Export the
    // promise is long settled and the await costs a microtask -- but a kit
    // served over the network can be slow or fail, and a JPG set in a
    // fallback face is exactly what cannot be allowed to leave the tool. If
    // it was NOT ready, the card is repainted before it is encoded, so the
    // file and the preview are the same canvas.
    if (!fontsReady) { await fontsPromise; render(); }

    // AND NEVER BEFORE THE BACKGROUND HAS ARRIVED, for the same reason: a
    // card whose chosen ground had not decoded would export the card's own
    // pale blue where the preview shows the artwork. All six are fetched at
    // boot, so this is normally already true; it is awaited rather than
    // assumed because the brief asks for it in those words.
    if (!bgReady()) { await bgPromise(); render(); }

    // Nothing leaves this tool with straight punctuation in it. Blur normally
    // fires first, but commit every block anyway and repaint, so the export
    // is both correct and still identical to the preview.
    let dirty = false;
    Object.values(EDIT).forEach((el) => {
      if (smartRich(el)) dirty = true;
      if (commitQuoteMarks(el)) dirty = true;
    });
    if (dirty) render();

    // Nothing is exported with copy silently missing from it. The card never
    // draws into the lockup's zone, so the file is always a valid card --
    // but if some of the writing is not on it, that is said plainly first.
    const held = lastLayout && lastLayout.hidden;
    if (held && held.lines) {
      const what = held.block === 'body' ? 'body copy' : 'the headline';
      const ok = window.confirm(
        `${held.lines} line${held.lines === 1 ? '' : 's'} of ${what} `
        + `${held.lines === 1 ? 'is' : 'are'} not on the card — the copy is too long to fit `
        + 'above the TODAY lockup, so it is not drawn. Download anyway?');
      if (!ok) return;
    }

    const raw = filenameInput.value.trim() || 'social-card';
    // The trailing hyphen trim is what the prefilled date needs: a writer who
    // types nothing downloads 261216.jpg rather than -261216.jpg.
    const safe = raw.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-')
                    .replace(/^-+|-+$/g, '') || 'social-card';
    const a = document.createElement('a');
    a.href = exportData();
    a.download = `${safe}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
    // The file is written; the writer goes back to the card they were on.
    if (exportModal && exportModal.open) exportModal.close();
  });

  /* ---------- proofreading ---------- */

  // Character offset -> (text node, offset). The editable is normally one
  // text node, but execCommand('insertText') on a paste can split it, so the
  // walk is the safe way to turn an offset from blockText() into a Range
  // position.
  function locate(el, offset) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let seen = 0, node;
    while ((node = walk.nextNode())) {
      const len = node.textContent.length;
      if (seen + len >= offset) return { node, offset: offset - seen };
      seen += len;
    }
    return node ? { node, offset: node.textContent.length } : null;
  }

  // How far down a line box the glyphs actually end. A Range rect is the
  // LINE box, which for this type is taller than the ink, so a mark drawn at
  // its foot floats well below the word. CSS puts half the leading above the
  // ascent, so the ink ends that much plus the ascent down -- the same sum
  // placeEditable uses to hit the baseline. Returned as a fraction, so it
  // works whatever the card is scaled to.
  function inkFraction(st, size) {
    const m = metrics(st, size);
    const lineH = size * st.leading;
    const half = (lineH - (m.fontAscent + m.fontDescent)) / 2;
    return Math.min(1, (half + m.fontAscent + m.descent * 0.45) / lineH);
  }

  function blockStyle(el) {
    if (el === EDIT.eyebrow) return [EYEBROW, EYEBROW.size];
    if (el === EDIT.dek) return [DEK, DEK.size];
    if (el === EDIT.source) return [SOURCE, SOURCE.size];
    if (el === EDIT.caption) return [CAPTION, CAPTION.size];
    if (el === EDIT.textHead) return [HEAD_STYLES.serif, lastLayout ? lastLayout.size : HEAD_STYLES.serif.fixed];
    if (el === EDIT.body) return [BODY, lastLayout && lastLayout.bodySize ? lastLayout.bodySize : BODY.size];
    // A meme caption's style and size are the layout's -- the panel it is in
    // decides its measure and the fitting sweep decides its size, so the
    // marks have to read the block the card actually drew.
    const cap = MEME_EDIT.indexOf(el);
    if (cap >= 0) {
      const b = lastLayout && lastLayout.blocks
        ? lastLayout.blocks.find((x) => x.cap === cap) : null;
      return b ? [b.st, b.size] : [memeCapStyle(cap), memeSpec(cap).size];
    }
    // The quote's size is whatever the automatic pass settled on this frame.
    if (el === EDIT.quote) return [QUOTE, lastLayout ? lastLayout.size : QUOTE.min];
    return [headStyle(), lastLayout ? lastLayout.size : headStyle().min];
  }

  // Where a character range is drawn, in viewport pixels. One rect per line,
  // because a flagged phrase can straddle one of the injected line breaks.
  function proofRects(el, start, end) {
    const a = locate(el, start), b = locate(el, end);
    if (!a || !b) return [];
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    const [st, size] = blockStyle(el);
    const f = inkFraction(st, size);
    return [...r.getClientRects()]
      .filter((q) => q.width > 0)
      .map((q) => ({ x: q.left, y: q.top, w: q.width, h: q.height * f }));
  }

  // Accepting a correction changes the text's length, which the typing path
  // forbids -- so it commits exactly the way the blur tidy-up does: write the
  // whole block, put the caret after the replacement, repaint.
  // The proofreader's Accept is the only other code that writes to a block,
  // and it is a splice too.
  function proofReplace(el, start, end, text) {
    // A rich block is edited in place, through the range the offsets name, so
    // the emphasis around the correction survives it.
    if (el.dataset.rich) {
      const a = locate(el, start), b = locate(el, end);
      if (!a || !b) return;
      const r = document.createRange();
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
      r.deleteContents();
      r.insertNode(document.createTextNode(text));
      el.normalize();
      syncBreakModel(el);
      render();
      return;
    }
    const cur = blockText(el);
    const next = cur.slice(0, start) + text + cur.slice(end);
    el.textContent = next;
    syncBreakModel(el);
    if (document.activeElement === el) setCaretOffset(el, start + text.length);
    if (el === EDIT.headline) headPristine = false;
    if (el === EDIT.textHead) textPristine = false;
    render();
  }

  function wireProofreading() {
    if (!window.proofreadUI || !window.proofreader) return;
    // `isCommercial()` was missing, and that is not a small omission: a
    // commercial card answered TRUE here, so the proofreader attached to
    // the HIDDEN TODAY eyebrow, headline and dek and never once to the
    // three blocks on screen. The meme card already fixed its half of this
    // the same way.
    const headlineCard = () => !isQuote() && !isText() && !isMeme() && !isCbCard();
    const blocks = [
      ['eyebrow', EDIT.eyebrow, 'display', () => !headlineCard() || !shown.eyebrow],
      ['headline', EDIT.headline, 'display', () => !headlineCard()],
      ['dek', EDIT.dek, 'prose', () => !headlineCard() || !shown.dek],
      ['quote', EDIT.quote, 'display', () => !isQuote() || !shown.quote],
      ['source', EDIT.source, 'display', () => !isQuote() || !shown.source],
      ['caption', EDIT.caption, 'prose', () => !isQuote() || !shown.caption],
      ['textHead', EDIT.textHead, 'display', () => !isText()],
      ['body', EDIT.body, 'prose', () => !isText()],
      // A meme caption is DISPLAY copy: fragments by design, lower case on
      // purpose in half the references, and conversational. The sentence
      // rules would nag at every one of them.
      ...MEME_EDIT.map((el, i) => [`meme${i}`, el, 'display',
        () => !isMeme() || !memeLive(i)]),
      // The Commercial Break card's three, DISPLAY copy every one: an
      // eyebrow in title case, a name that is two proper nouns and a
      // headline that is a question fragment. The sentence-level rules
      // would nag at all three, which is the meme caption's own reasoning.
      ['cbEyebrow', EDIT.cbEyebrow, 'display',
        () => !isCommercial() || !shown.cbEyebrow],
      ['cbTitle', EDIT.cbTitle, 'display', () => !isCommercial()],
      ['cbHead', EDIT.cbHead, 'display', () => !isCommercial()],
      // The Quote card's two, DISPLAY copy for the Title card's own reason:
      // a label shouted in caps and a quote fragment would both be nagged at
      // by the sentence-level rules.
      ['cbqEyebrow', EDIT.cbqEyebrow, 'display',
        () => !isCbQuote() || !shown.cbqEyebrow],
      ['cbqQuote', EDIT.cbqQuote, 'display', () => !isCbQuote()],
      // The Discussion card's pair, DISPLAY like every other Commercial
      // Break block: a prompt is a fragment and a call to action is three
      // words, so the sentence-level rules would nag at both.
      ['cbdHead', EDIT.cbdHead, 'display', () => !isCbDiscussion()],
      ['cbdCta', EDIT.cbdCta, 'display', () => !isCbDiscussion()],
    ];
    for (const [name, el, register, hidden] of blocks) {
      window.proofreadUI.attach({
        name, el, register, hidden,
        host: stage,
        read: () => blockText(el),
        rects: (a, b) => proofRects(el, a, b),
        replace: (a, b, t) => proofReplace(el, a, b, t),
      });
    }
    window.proofreadUI.setNote(document.getElementById('proofNote'));
  }

  /* ---------- emphasis ---------- */

  // The browser owns the markup, which is the point: it already knows how to
  // bold a selection that straddles paragraphs, and the canvas reads what it
  // produced rather than keeping a second model of it in step.
  // Chrome's own default, asserted rather than assumed: with styleWithCSS on
  // it would wrap a selection in a styled span, which the sanitiser strips --
  // and the emphasis would vanish as it was applied.
  try { document.execCommand('styleWithCSS', false, false); } catch (e) { /* older engines */ }

  const boldBtn = document.getElementById('boldBtn');
  const italicBtn = document.getElementById('italicBtn');
  const markBtn = document.getElementById('markBtn');
  if (boldBtn) boldBtn.addEventListener('mousedown', (e) => { e.preventDefault(); emphasise('bold'); });
  if (italicBtn) italicBtn.addEventListener('mousedown', (e) => { e.preventDefault(); emphasise('italic'); });
  if (markBtn) markBtn.addEventListener('mousedown', (e) => { e.preventDefault(); emphasise('mark'); });

  // Whichever block is being edited, which is what makes one pair of buttons
  // serve every card: the selection the browser already has is the thing
  // being emphasised, and it belongs to exactly one block.
  function emphasisTarget() {
    const live = document.activeElement;
    if (live && live.dataset && live.dataset.rich && !live.hidden) return live;
    // The block last edited, so that clicking the button does not count as
    // leaving the text. Nothing edited yet means nothing to emphasise --
    // picking a block for the writer would be guessing at which.
    if (lastEdited && !lastEdited.hidden) return lastEdited;
    return null;
  }

  // The style of the block the buttons are aimed at, read off the layout
  // rather than kept in a second table: the layout already knows which block
  // each editable is and in what face it is drawn.
  function emphasisBlock() {
    const el = emphasisTarget();
    if (!el || !lastLayout) return null;
    return lastLayout.blocks.find((x) => x.el === el) || null;
  }
  function emphasisStyle() {
    const b = emphasisBlock();
    return b ? b.st : null;
  }

  // WHETHER A BLOCK MAY BE HIGHLIGHTED, and the ONE place the question is
  // answered -- read by the button's state, by the action behind it and by
  // the drawing pass, which is the whole point. It shipped as two gates
  // written separately, `isCbQuote() || isCbDiscussion()` on the button and
  // `isCbQuote()` in the action, and they disagreed: on a Discussion card the
  // button enabled itself and clicking it did nothing at all. The suite
  // missed it because it set <mark> markup directly rather than clicking.
  //
  // IT IS A COMMERCIAL BREAK FEATURE, where the yellow is part of the design,
  // and within that family it is offered on CHARCOAL COPY ONLY -- which is
  // the whole answer to contrast rather than a mechanism for it: a highlight
  // can then only ever sit behind charcoal type, so nothing flips an ink and
  // no run is ever drawn white on yellow (measured 1.26:1) or yellow on
  // yellow (the Title card's own title, on the Blue preset).
  //
  // DERIVED FROM `inkHex`, the colour the canvas ACTUALLY fills the block
  // with, rather than from a list of block names: every Commercial Break
  // block has carried one since the Title card shipped, so a preset or a
  // block added later is answered with nothing to keep in step. It comes to
  // the Title card's headline, the Quote card's quote and both of the
  // Discussion card's blocks -- which are exactly the four editables the
  // markup already gives `.on-light`, and that agreement is the confirmation
  // that this is the card's own distinction and not a new one.
  function highlightable(b) {
    return !!b && isCbCard() && b.inkHex === MEME_INK;
  }

  function emphasisAllowed() {
    const b = emphasisBlock();
    const st = b ? b.st : null;
    if (!st) return { bold: false, italic: false, mark: false, idle: true };
    return { bold: canBold(st), italic: canItalic(st),
             mark: highlightable(b), idle: false };
  }

  // The buttons offer what the block under the caret can actually be set in,
  // and show whether the selection already is.
  function syncEmphasisRow() {
    const allow = emphasisAllowed();
    const live = document.activeElement;
    const inside = !!(live && live.dataset && live.dataset.rich);
    const state = (cmd) => {
      if (!inside) return false;
      try { return document.queryCommandState(cmd); } catch (e) { return false; }
    };
    const set = (btn, on, allowed, why) => {
      if (!btn) return;
      btn.disabled = !allowed;
      btn.classList.toggle('active', allowed && on);
      btn.setAttribute('aria-pressed', String(allowed && on));
      btn.title = allowed ? why[0] : why[1];
    };
    set(boldBtn, state('bold'), allow.bold,
        ['Bold the selection', allow.idle ? 'Click into the card first'
          : 'This type is already the heaviest weight its family has']);
    set(italicBtn, state('italic'), allow.italic,
        ['Italicize the selection', allow.idle ? 'Click into the card first'
          : 'This typeface has no italic']);
    // HIGHLIGHT needs no face behind it -- it paints a rectangle rather than
    // changing the type -- so what gates it is highlightable(), and the
    // DISABLED title says which of its two halves failed rather than giving
    // one reason for both. A writer on a Title card's yellow title and a
    // writer on a TODAY headline are being told different things.
    set(markBtn, markedSelection(), allow.mark,
        ['Highlight the selection',
         allow.idle ? 'Click into the card first'
           : !isCbCard() ? 'Highlighting is a Commercial Break feature'
           : 'Only this card\u2019s charcoal copy can be highlighted']);
  }

  // Whether the selection is already highlighted. `queryCommandState` has
  // no entry for <mark>, so the markup is read directly -- which is also what
  // makes the button able to TOGGLE a highlight off.
  //
  // TWO QUESTIONS, BOTH OF THEM NECESSARY. A caret or a drag INSIDE a
  // highlighted run answers the first: the ancestor walk. A selection that
  // CONTAINS one answers only the second, and that case is not exotic --
  // select-all is where a range's startContainer is the editable itself
  // rather than a text node under the mark, so the walk sees nothing. With
  // only the walk, select-all over already-highlighted copy read as unmarked
  // and the click wrapped a SECOND <mark> around the first: nested marks, and
  // a highlight that could not be taken off the way it was put on.
  //
  // Touching any mark therefore means the click CLEARS, which is what
  // toggleMark()'s own off-branch already does -- it unwraps every mark the
  // selection touches -- so the predicate and the action agree, the toggle is
  // two-state, and nothing can nest.
  function markedSelection() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    let n = range.startContainer;
    while (n && n !== document.body) {
      if (n.nodeType === Node.ELEMENT_NODE
          && MARK_TAG.test(n.tagName.toLowerCase())) return true;
      n = n.parentNode;
    }
    if (range.collapsed) return false;
    const root = range.commonAncestorContainer;
    const host = root.nodeType === Node.ELEMENT_NODE ? root : root.parentNode;
    if (!host || !host.querySelectorAll) return false;
    return [...host.querySelectorAll('mark')].some((m) => range.intersectsNode(m));
  }

  // Wrapping a selection in <mark>, and unwrapping it again. execCommand
  // has no highlight of its own that writes this tag -- `hiliteColor`
  // writes a styled span, which sanitiseRich() strips -- so the range is
  // wrapped directly. The selection is put BACK afterwards, so a second
  // click toggles the same words off rather than acting on nothing.
  function toggleMark(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (range.collapsed) return;
    if (markedSelection()) {
      // Off: unwrap every mark the selection touches. Done over a list
      // taken first, because unwrapping moves the nodes being walked.
      const marks = [...el.querySelectorAll('mark')]
        .filter((m) => range.intersectsNode(m));
      for (const m of marks) {
        while (m.firstChild) m.parentNode.insertBefore(m.firstChild, m);
        m.remove();
      }
      el.normalize();
      return;
    }
    const mark = document.createElement('mark');
    try {
      mark.appendChild(range.extractContents());
      range.insertNode(mark);
    } catch (e) { return; }
    el.normalize();
    const back = document.createRange();
    back.selectNodeContents(mark);
    sel.removeAllRanges();
    sel.addRange(back);
  }

  document.addEventListener('selectionchange', syncEmphasisRow);

  function emphasise(kind) {
    const el = emphasisTarget();
    if (!el) return;
    if (document.activeElement !== el) el.focus();
    const allow = emphasisAllowed();
    if (kind === 'mark') {
      // The SAME predicate the button's own state reads. Asking the question
      // a second way here is what shipped a live button that did nothing.
      if (!allow.mark) { syncEmphasisRow(); return; }
      toggleMark(el);
      sanitiseRich(el);
      render();
      syncEmphasisRow();
      return;
    }
    if (kind === 'italic' ? !allow.italic : !allow.bold) { syncEmphasisRow(); return; }
    document.execCommand(kind === 'italic' ? 'italic' : 'bold');
    sanitiseRich(el);
    render();
  }

  /* ---------- the card as a document ---------- */

  // Everything that makes this card THIS card, and nothing transient: no
  // drag, no selection. A host can hold one of these per
  // card and swap them through the single live engine. Images are kept as
  // the decoded Image objects they already are -- nothing is re-encoded, so
  // a round trip through here cannot cost a card any quality.
  // The document a new card starts from: the engine's own start-up state,
  // snapshotted once, with everything that belongs to one particular card --
  // its photo, its bubbles, a picked colour, its file name -- cleared. It
  // lives here, beside getState(), so that a field added to the card joins it
  // automatically instead of having to be remembered in a second list kept
  // somewhere else.
  let pristineDoc = null;
  function blankDoc(style) {
    const base = pristineDoc || getState();
    const kind = CARD_STYLES.indexOf(style) > 0 ? style : 'headline';
    const doc = {
      ...base,
      cardStyle: kind,
      text: { ...base.text },
      align: { ...base.align },
      shown: { ...base.shown },
      grad: { ...base.grad },
      photo: null, bubbles: [null, null],
      image: null, social: null, filename: '',
      memeLayout: 'single', memePristine: true,
      memePanels: [null, null, null, null],
      memeCaps: memeDefaultCaps('single'),
      // THE ONE FIELD CARRIED OVER FROM THE LIVE CARD, and the exception is
      // named rather than left to be discovered: a Commercial Break series
      // is one colour, so a new card opens in whichever the writer is
      // working in. Everything else about it still starts from the
      // template, which is what the snapshot above is for.
      cbColour,
    };
    if (kind === 'meme') {
      // The references' own copy, which is what a new Meme card starts from.
      doc.text = { ...doc.text, ...memeDefaultText('single') };
      doc.align = { ...doc.align, h: 'center' };
    }
    // NEITHER THE INK NOR THE LOCKUP IS SET for a Text card. Its charcoal
    // type and dark mark -- measured off its reference, whose ink is
    // rgb(54,59,67) -- are `inkFallback()` and `logoFallback()`'s answers
    // now. Written here they would pin every new Text card and the automatic
    // check could never fire on one.
    return doc;
  }

  // Switching the LIVE card's style. Cards are never converted by the
  // workspace -- a style button makes a new card -- so this exists for
  // setState()'s benefit and for the suite.
  const CARD_STYLES = ['headline', 'quote', 'text', 'meme', 'commercial', 'cbquote', 'cbdiscussion'];
  function setCardStyle(key) {
    const next = CARD_STYLES.indexOf(key) > 0 ? key : 'headline';
    if (next === cardStyle) return;
    cardStyle = next;
    textGood = null;
    refusedCause = null;
    syncGradientEnabled();
    syncFontSelect();
    syncMemeControls();
    render();
  }

  // The arrangement. Panels a smaller arrangement cannot show are KEPT in
  // their slots rather than discarded, so 4 -> 1 -> 4 brings the photographs
  // and the captions back and there is nothing destructive to confirm.
  function setMemeLayout(key) {
    if (!MEME_LAYOUTS[key] || key === memeLayout) return;
    memeLayout = key;
    if (memePristine) {
      memeDefaultCaps(key).forEach((c, i) => Object.assign(memeCaps[i], c));
      const t = memeDefaultText(key);
      MEME_EDIT.forEach((el, i) => { if (el) el.innerHTML = t[MEME_KEYS[i]]; });
    }
    if (memeSel >= memeCount()) memeSel = -1;
    textGood = null;
    syncMemeControls();
    render();
  }

  function panelState(p) {
    return p ? { img: p.img, scaleMultiplier: p.scaleMultiplier, panX: p.panX, panY: p.panY } : null;
  }

  function imageState(kind) {
    const el = insets[kind];
    return el
      ? { ...panelState(el), kind, shape: el.shape, ar: el.ar, placed: !!el.placed,
          at: imageAt(el), x: el.x, y: el.y, w: el.w, h: el.h }
      : null;
  }

  function getState() {
    return {
      cardStyle,
      // Markup, every block of it: emphasis lives in the DOM the browser
      // edits rather than in a model kept beside it, so the document has to
      // carry the DOM. Reading innerHTML escapes what the writer typed and
      // setting it puts the same characters back, so the round trip is the
      // text they wrote either way.
      //
      // THROUGH `cleanHTML()` FOR EVERY BLOCK, which hands back a plain
      // `innerHTML` for one that does not take the writer's breaks -- so
      // this is one rule rather than a list of which blocks are special,
      // and the list is exactly what went stale. Measured before the
      // change: the TODAY headline was stored straight from the overlay, so
      // a card saved after a render carried the CANVAS's soft breaks in its
      // copy; loading it read them back as the writer's, which is this
      // file's recorded regression arriving through the store.
      text: {
        eyebrow: cleanHTML(EDIT.eyebrow),
        headline: cleanHTML(EDIT.headline),
        dek: cleanHTML(EDIT.dek),
        quote: cleanHTML(EDIT.quote),
        source: cleanHTML(EDIT.source),
        caption: cleanHTML(EDIT.caption),
        textHead: cleanHTML(EDIT.textHead),
        body: cleanHTML(EDIT.body),
        meme0: cleanHTML(EDIT.meme0),
        meme1: cleanHTML(EDIT.meme1),
        meme2: cleanHTML(EDIT.meme2),
        meme3: cleanHTML(EDIT.meme3),
        memeCentre: cleanHTML(EDIT.memeCentre),
        cbEyebrow: cleanHTML(EDIT.cbEyebrow),
        cbTitle: cleanHTML(EDIT.cbTitle),
        cbHead: cleanHTML(EDIT.cbHead),
        cbqEyebrow: cleanHTML(EDIT.cbqEyebrow),
        cbqQuote: cleanHTML(EDIT.cbqQuote),
        cbdHead: cleanHTML(EDIT.cbdHead),
        cbdCta: cleanHTML(EDIT.cbdCta),
      },
      headPristine,
      headKey,
      textHeadKey,
      textPristine,
      align: { ...align },
      listStyle,
      textPlace,
      typeset,
      ink,
      eyebrowInk,
      logoKey,
      shown: { ...shown },
      grad: { ...grad },
      // The chosen background rides here like any other field, so it saves,
      // reloads, duplicates and reaches the thumbnail for free. The
      // PHOTOGRAPH is stored beside it untouched -- the two are alternative
      // treatments at paint time, never a replacement in state.
      bgKey,
      photo: panelState(photo),
      bubbles: bubbles.map((b) => (b ? { ...panelState(b), cx: b.cx, cy: b.cy, thumb: b.thumb } : null)),
      image: imageState('photo'),
      social: imageState('social'),
      memeLayout,
      memePristine,
      memePanels: memePanels.map(panelState),
      memeCaps: memeCaps.map((c) => ({ ...c })),
      // Commercial Break. A field added to the card must join getState(), or
      // it leaks from one card to the next -- the rule this engine has
      // already been caught by twice.
      cbPhoto: panelState(cbPhoto),
      // The inset rides in state like any other field, so it lands in the
      // thumbnail, the reload and the export, and a change to it commits a
      // provisional card. `w` travels with it because it is the writer's
      // own; the frame's x and y are the TEMPLATE's and are derived, so
      // storing either would be a second place for them to live.
      cbqInset: cbqInset
        ? { ...panelState(cbqInset),
            x: Math.round(cbqInset.x == null ? CBQ_INSET_X : cbqInset.x),
            y: Math.round(cbqInset.y == null ? CBQ_INSET_TOP : cbqInset.y) }
        : null,
      cbColour,
      // Written by every card this engine produces, so the one-time
      // correction above knows it has nothing to do here.
      cbBreaksFixed: true,
      // The same marker for the three TODAY blocks, whose stored markup has
      // always carried the canvas's own soft breaks -- see
      // `fixLegacyHeadBreaks()` for why that matters now and did not before.
      headBreaksFixed: true,
      ...(cbLegacyText ? { cbLegacyText } : {}),
      ...(headLegacyText ? { headLegacyText } : {}),
      filename: filenameInput.value,
    };
  }

  // THE ONE-TIME CORRECTION OF LEGACY CARDS. For one day the canvas's own
  // soft breaks were read back as the writer's and were stored with the
  // card, so a record written then holds yesterday's wrapping frozen into
  // its copy. Those newlines are collapsed ONCE, which lets the text reflow
  // under the corrected engine; the words, the punctuation and the emphasis
  // are untouched, and the originals are kept on the card as
  // `cbLegacyText` so nothing is lost.
  //
  // It cannot run twice: the marker rides in the card's own state, so it is
  // saved with it and a corrected card is never corrected again. A card
  // made today carries the marker from `blankDoc()` and is skipped, which
  // is what keeps a DELIBERATE break safe. Gated on the style, so no other
  // collection's cards are touched.
  // Known and accepted: a manual break typed during that one day goes with
  // the frozen ones, because nothing in the record tells them apart.
  const CB_TEXT_KEYS = ['cbEyebrow', 'cbTitle', 'cbHead'];
  function cbFixLegacyBreaks(st) {
    if (!st || st.cardStyle !== 'commercial' || st.cbBreaksFixed) return st;
    const was = {};
    let found = false;
    CB_TEXT_KEYS.forEach((k) => {
      const v = (st.text && st.text[k]) || '';
      if (/\n/.test(v)) { was[k] = v; found = true; }
    });
    if (!found) return { ...st, cbBreaksFixed: true };
    const text = { ...st.text };
    CB_TEXT_KEYS.forEach((k) => {
      if (was[k] !== undefined) text[k] = was[k].replace(/\n/g, ' ');
    });
    return { ...st, text, cbBreaksFixed: true, cbLegacyText: was };
  }

  // AND THE SAME CORRECTION FOR THE TODAY BLOCKS, which needs stating
  // because the reasoning that says it is unnecessary is wrong and is easy
  // to reach. Enter was inert on the eyebrow, the headline and the dek
  // until they were given `data-breaks`, so it looks as though no saved card
  // can carry a break in them -- but `syncEditableBreaks()` has always
  // written the canvas's chosen SOFT breaks into the overlay as real
  // newlines, and `getState()` stores the overlay's markup. Every TODAY card
  // ever saved therefore holds yesterday's wrapping in its copy. It was
  // harmless while `inlineParas()` collapsed it on the way back in; read
  // through the model it would come back as the writer's own, which is this
  // file's recorded regression arriving through the store instead of
  // through the key.
  //
  // So those newlines are collapsed ONCE and the originals kept as
  // `headLegacyText`; the words, the punctuation and the emphasis are
  // untouched. The marker rides in the card's own state, so a corrected card
  // is never corrected twice and a break typed from today survives. NOT
  // gated on a style, unlike the Commercial Break correction above: these
  // three blocks exist on every card this engine makes, merely hidden on the
  // styles that do not draw them.
  const HEAD_TEXT_KEYS = ['eyebrow', 'headline', 'dek'];
  function fixLegacyHeadBreaks(st) {
    if (!st || st.headBreaksFixed) return st;
    const was = {};
    let found = false;
    HEAD_TEXT_KEYS.forEach((k) => {
      const v = (st.text && st.text[k]) || '';
      if (/\n/.test(v)) { was[k] = v; found = true; }
    });
    if (!found) return { ...st, headBreaksFixed: true };
    const text = { ...st.text };
    HEAD_TEXT_KEYS.forEach((k) => {
      if (was[k] !== undefined) text[k] = was[k].replace(/\n/g, ' ');
    });
    return { ...st, text, headBreaksFixed: true, headLegacyText: was };
  }

  function setState(raw) {
    if (!raw) return;
    const st = fixLegacyHeadBreaks(cbFixLegacyBreaks(raw));
    cardStyle = CARD_STYLES.indexOf(st.cardStyle) > 0 ? st.cardStyle : 'headline';
    EDIT.eyebrow.innerHTML = st.text.eyebrow || '';
    EDIT.headline.innerHTML = st.text.headline || '';
    EDIT.dek.innerHTML = st.text.dek || '';
    EDIT.quote.innerHTML = st.text.quote || '';
    EDIT.source.innerHTML = st.text.source || '';
    EDIT.caption.innerHTML = st.text.caption || '';
    EDIT.textHead.innerHTML = st.text.textHead || '';
    EDIT.body.innerHTML = st.text.body || '';
    MEME_EDIT.forEach((el, i) => { if (el) el.innerHTML = st.text[MEME_KEYS[i]] || ''; });
    // A STORED CARD'S MARKUP IS THE MODEL'S -- `cleanHTML()` is what put
    // it there -- so the pair starts again from it. Reseeding rather than
    // splicing is right here and only here: there are no soft breaks in a
    // record, so every newline in one is the writer's.
    EDIT.cbEyebrow.innerHTML = st.text.cbEyebrow || '';
    EDIT.cbTitle.innerHTML = st.text.cbTitle || '';
    EDIT.cbHead.innerHTML = st.text.cbHead || '';
    if (EDIT.cbqEyebrow) EDIT.cbqEyebrow.innerHTML = st.text.cbqEyebrow || '';
    if (EDIT.cbqQuote) EDIT.cbqQuote.innerHTML = st.text.cbqQuote || '';
    if (EDIT.cbdHead) EDIT.cbdHead.innerHTML = st.text.cbdHead || '';
    if (EDIT.cbdCta) EDIT.cbdCta.innerHTML = st.text.cbdCta || '';
    cbPhoto = st.cbPhoto ? { ...st.cbPhoto } : null;
    // A record saved while the frame still had a width carries one; it is
    // simply not read, and the frame comes back at its one approved size
    // wherever the writer had put it.
    cbqInset = st.cbqInset ? { ...st.cbqInset } : null;
    cbqSel = false;
    cbqAdj = false;
    // Validated against the list rather than trusted: a record saved before
    // the presets existed carries none, and falls back to the one the card
    // was always drawn in.
    cbColour = CB_PRESETS.some((x) => x.key === st.cbColour)
      ? st.cbColour : CB_PRESETS[0].key;
    // Carried so a corrected card can still be recovered from its record.
    cbLegacyText = st.cbLegacyText || null;
    headLegacyText = st.headLegacyText || null;
    // Whatever was stored, only emphasis and paragraphs come back out of it.
    Object.values(EDIT).forEach((el) => { if (el) sanitiseRich(el); });
    // EVERY BLOCK THAT TAKES THE WRITER'S BREAKS, read off the markup rather
    // than listed here. A hand-written list is exactly what goes stale when
    // a block is added, and this one already had: the Discussion card's two
    // blocks carry `data-breaks` and were never on it, so their models kept
    // the PREVIOUS card's text across a switch. `reseedBreaks()` ignores an
    // element without the attribute, so the filter is belt and braces.
    Object.values(EDIT).filter((el) => el && el.dataset && el.dataset.breaks)
      .forEach(reseedBreaks);
    headPristine = !!st.headPristine;
    headKey = st.headKey in HEAD_STYLES ? st.headKey : 'sans';
    textRefused = false;
    refusedCause = null;
    // The last card's blocks are not this one's, so the hard floor has
    // nothing to put back until this card has rendered once.
    textGood = null;
    memeLayout = MEME_LAYOUTS[st.memeLayout] ? st.memeLayout : 'single';
    memePristine = st.memePristine !== false;
    for (let i = 0; i < MEME_SLOTS; i++) {
      const p = st.memePanels && st.memePanels[i];
      memePanels[i] = p && p.img ? { ...p } : null;
    }
    memeDefaultCaps(memeLayout).forEach((c, i) => {
      const saved = st.memeCaps && st.memeCaps[i];
      Object.assign(memeCaps[i], c, saved ? { ...saved } : null);
    });
    // The same invariant, however a card arrives: the centre caption wins a
    // state that somehow carries both, because that is the one a card with
    // no panels can still show.
    memeExclude(MEME_CENTRE);
    memeSel = -1;
    memeDropAt = -1;
    textHeadKey = st.textHeadKey in TEXT_HEADS ? st.textHeadKey : 'serif';
    textPristine = st.textPristine !== false;
    syncFontSelect();
    align.h = st.align.h; align.v = st.align.v;
    // A record saved before this carries none and comes back at the head,
    // which is where it already drew: no migration, and nothing a writer
    // approved moves under them.
    textPlace = TEXT_PLACES.includes(st.textPlace) ? st.textPlace : 'top';
    syncAlignButtons();
    listStyle = LIST_STYLES.includes(st.listStyle) ? st.listStyle : 'plain';
    syncListSelect();
    typeset = st.typeset !== false;
    if (typesetToggle) typesetToggle.checked = typeset;
    Object.assign(shown, st.shown);
    eyebrowToggle.checked = shown.eyebrow;
    dekToggle.checked = shown.dek;
    gradToggle.checked = shown.gradient;
    syncQuoteToggles();
    syncTextToggles();
    Object.assign(grad, st.grad);
    strengthRange.value = String(grad.strength);
    heightRange.value = String(grad.height);
    // The swatch rides inside `grad`, so it is restored by the assign above
    // for free -- this is only the chips catching up with it.
    syncSwatches();
    photo = st.photo ? { ...st.photo } : null;
    bubbles[0] = st.bubbles[0] ? { ...st.bubbles[0] } : null;
    bubbles[1] = st.bubbles[1] ? { ...st.bubbles[1] } : null;
    // A card saved under the band model has no y and names a band instead of
    // one of the three shapes; it comes back unplaced and finds its own spot
    // on the next render rather than being dropped.
    for (const kind of INSET_KINDS) {
      const src = kind === 'social' ? st.social : st.image;
      const el = src && src.img ? { ...src, kind } : null;
      insets[kind] = el;
      if (!el) continue;
      if (kind === 'photo') {
        if (!IMAGE_SHAPES[el.shape]) el.shape = 'horizontal';
        el.ar = IMAGE_SHAPES[el.shape].ar;
      } else if (!(el.ar > 0)) {
        // A screenshot's aspect is the file's, so it can always be
        // recovered from the decoded image rather than trusted from state.
        el.ar = (el.img.naturalWidth || el.img.width)
              / (el.img.naturalHeight || el.img.height) || 1;
      }
      if (typeof el.y !== 'number') el.placed = false;
      // A card saved before the picture had a boundary: the slot is derived
      // from where the frame was, so one that sat high on the card comes
      // back near the top of the copy rather than at a fixed place.
      if (typeof el.at !== 'number') {
        el.at = typeof el.y === 'number' && el.y > H / 2 ? 1 : 0;
      }
      const box = frameSize(el, el.w);
      el.w = box.w;
      el.h = box.h;
    }
    insetSel = null;
    imgRefused = false;
    syncImageControls();
    selected = -1;
    adjusting = false;
    bubbleDrag = null;
    filenameInput.value = st.filename || '';
    // The colour and eyebrow setters each repaint; call them before the
    // rebuilds so the controls are marked from the state that is now live.
    // NULL IS AUTOMATIC and must survive the round trip. A record saved
    // before this carries an explicit hex and comes back PINNED, which is
    // the stated limit rather than a fault: nothing a writer already approved
    // is changed under them, and the first background change re-evaluates it.
    ink = TEXT_INKS.some((c) => c.hex === st.ink) ? st.ink : null;
    inkAuto = null;
    eyebrowInk = st.eyebrowInk && EYEBROW_INKS.some((c) => c.hex === st.eyebrowInk) ? st.eyebrowInk : null;
    syncInkRows();
    syncInkVars();
    // NULL IS AUTOMATIC and must survive the round trip. A record saved
    // before this carries an explicit 'white' or 'black' and comes back
    // PINNED, which is the stated limit: the feature reaches cards made
    // from here on, and nothing a writer already approved is changed under
    // them.
    logoKey = logoImgs[st.logoKey] ? st.logoKey : null;
    logoAuto = null;
    syncLogoRow();
    // A record naming a background this workspace does not serve -- a TODAY
    // card opened on a brand that declares none -- comes back with no colour
    // rather than a key nothing can draw.
    bgKey = BG_BY_KEY[st.bgKey] ? st.bgKey : null;
    syncBgRow();
    syncGradientEnabled();
    buildUploadSlot();
    buildBubbleControls();
    syncMemeControls();
    // The Commercial Break panel, which setState() never caught up with:
    // its two checkboxes were left showing the PREVIOUS card's `shown` and
    // the colour pills would have gone the same way. One call, beside the
    // meme card's own.
    syncCbControls();
    syncCbqControls();
    syncGradientEnabled();
    render();
  }

  window.__card = {
    getState,
    setState,
    blankDoc,
    cardStyle: () => cardStyle,
    setCardStyle,
    // The meme card, for the suite and for the workspace. The rects are the
    // layout's own, so a test measures what the card draws rather than
    // re-deriving it.
    meme: {
      layout: () => memeLayout,
      setLayout: setMemeLayout,
      layouts: MEME_ORDER.map((k) => ({ key: k, ...MEME_LAYOUTS[k] })),
      rects: memeRects,
      caps: memeCaps,
      panels: memePanels,
      setPanelImage: setMemePanelImage,
      removePanel: removeMemePanel,
      movePanel: moveMemePanel,
      swapPanels: swapMemePanels,
      select: selectMemePanel,
      selected: () => memeSel,
      setCap: setMemeCap,
      // The strip's width is the line's ADVANCE plus the padding, so the
      // suite has to be able to measure a line the way the card does rather
      // than re-implement setStyle beside it.
      measure: (text, st, size) => measureFlagged(text, null, st, size),
      spec: { centre: MEME_CENTRE_SPEC, panel: MEME_PANEL_SPEC,
              padX: MEME_PAD_X, padY: MEME_PAD_Y, edge: MEME_EDGE, side: MEME_SIDE,
              ink: MEME_INK, boxes: MEME_BOXES, logo: { x: MEME_LOGO_X, y: MEME_LOGO_Y } },
    },
    layout: chooseLayout, grad, gradientColour,
    // The Commercial Break picture's crop -- the pan and the zoom -- so the
    // suite can assert that a drag moves the PICTURE and not its frame.
    cbPhoto: () => (cbPhoto ? { ...cbPhoto, img: !!cbPhoto.img } : null),
    // The Quote card's bordered image, for the suite: the file input's own
    // path is driven in `tests/franchises.js`, and this is what lets the
    // geometry be exercised at three aspects without three files.
    setCbqInset,
    cbqInset: () => (cbqInset ? { ...cbqInset, img: !!cbqInset.img } : null),
    // Where the frame may go, and putting it somewhere: the suite drives the
    // rails without a pointer, exactly as it drives a bubble's.
    cbqInsetArea: () => (lastLayout ? cbqInsetArea(lastLayout) : null),
    setCbqInsetPos: (x, y) => {
      if (!cbqInset) return;
      cbqInset.x = x; cbqInset.y = y;
      render();
    },
    cbqSelected: () => ({ selected: cbqSel, adjusting: cbqAdj }),
    setCbqAdjust: (on) => { cbqAdj = !!on; syncCbqControls(); render(); },
    // The size ladder's own candidates for a piece of copy, so the suite can
    // check WHY a step was or was not taken rather than only which size came
    // out. Read-only: it measures, and changes nothing about the live card.
    cbLadder: (text) => cbHeadCands(text, null, cbHeadBox())
      .map((c) => ({ size: c.size, n: c.lines.length, lines: c.lines,
                     over: c.over, overLines: c.overLines, overBox: c.overBox,
                     even: c.even })),
    // The brand this page is set in, and where its lockup is actually
    // painted -- the suite measures what the card draws rather than
    // re-deriving it beside the engine.
    brand: BRAND, logoRect, logoDrawRect, swatches: SWATCHES,
    fontsMissing: () => window.__fontsMissing || [],
    headStyle: () => ({ ...headStyle(), key: headKey }),
    shown,
    styles: { EYEBROW, DEK, HEAD_STYLES, QUOTE, SOURCE, CAPTION, BODY },
    emphasise,
    emphasisAllowed,
    blockRich: (id) => blockRich(EDIT[id]),
    bodyParas: () => blockParas(EDIT.body),
    pristine: () => headPristine,
    align,
    setAlign: (h, v) => { if (h) align.h = h; if (v) align.v = v; syncGradientEnabled(); render(); },
    gradSide, gradientOn: () => gradientOn(),
    setTypeset: (on) => {
      typeset = !!on;
      if (typesetToggle) typesetToggle.checked = !!on;
      render();
    },
    typeset: () => typeset,
    // The list: the style, the derived marker column, and where each marker
    // was actually drawn. The suite reads the rows rather than the pixels
    // wherever it can, and the pixels where only they will do.
    setListStyle,
    listStyle: () => listStyle,
    // The text card's vertical placement: what is STORED, and the shift the
    // layout actually spent, so the suite can read the decision and the
    // pixels beside each other.
    textPlace: () => textPlace,
    setTextPlace: (v) => {
      if (!TEXT_PLACES.includes(v)) return;
      textPlace = v;
      syncAlignButtons();
      releasePicks();
      render();
    },
    textShift: () => (lastLayout ? lastLayout.shiftY || 0 : 0),
    listRows: () => ((lastLayout && lastLayout.listRows) || []).map((r) => ({ ...r })),
    listIndent: () => (lastLayout ? lastLayout.listIndent || 0 : 0),
    listChecks: () => [...EDIT.body.children].map((d) => d.dataset.checked === '1'),
    toggleCheck: (i) => toggleListItem(i),
    moveItem,
    listGeom: { LIST_GUTTER, MARK_INSET, BULLET_D, MARK_RISE, MARK_GAP,
                BOX_SIDE, BOX_STROKE, TICK_STROKE, LIST_STYLES },
    polishLines, blockText, lineFault, isolatedCount, raggedness, endsPhrase, TYPESET,
    // The phrase-aware terms, so the suite can check the REASONING behind a
    // setting and not only the lines that came out of it -- the shape
    // `cbLadder()` already takes on the Commercial Break card.
    headFault, shortMid, sentenceEnds, splitSentences,
    geom: { W, H, BOX_W, BOX_LEFT, QUOTE_BOX_W, SAFE_TOP, TOP_LIMIT, CENTRE_X,
            GAP_QUOTE_SOURCE, GAP_SOURCE_CAPTION, GAP_QUOTE_LOGO,
            TEXT_TOP, GAP_HEAD_BODY, PARA_EXTRA, TEXT_LOGO_CLEAR, CARD_BG,
            BUBBLE_D, BUBBLE_R, BUBBLE_RING, BUBBLE_EDGE, BUBBLE_CLEAR, BUBBLE_GAP,
            IMAGE_MIN_W },

    // The two inset pictures, for the suite and for anything scripted. The
    // kind is the LAST argument and defaults to the photograph, so every
    // call written before there were two still means what it said.
    setSupportImage: (img, shape, kind) => {
      setInsetImage(kind || 'photo', img, shape);
      return frameOf(insets[kind || 'photo']);
    },
    setSupportShape: setImageShape,
    setSocialWidth,
    resetSocial,
    supportFrame: (kind) => frameOf(insets[kind || 'photo']),
    supportState: (kind) => imageState(kind || 'photo'),
    supportPlaced: (kind) => {
      const el = insets[kind || 'photo'];
      return imageInFlow(el) ? !!frameOf(el) : !!(el && el.placed);
    },
    supportHomeless: imageHomeless,
    // In flow: which boundary a picture is on, where the boundaries are,
    // whether the copy left room for it, and a drop on a given boundary,
    // through the same commit-and-rule-on-it path a pointer takes.
    supportSlot: (kind) => (insets[kind || 'photo'] ? imageAt(insets[kind || 'photo']) : null),
    supportSlots: () => (isText() ? slotBoundaries() : null),
    supportHeld: (kind) => {
      const held = (lastLayout && lastLayout.held) || [];
      return kind ? held.includes(kind) : held.length > 0;
    },
    supportRefused: () => imgRefused,
    dropSupportAt: (slot, kind) => {
      const el = insets[kind || 'photo'];
      if (!imageInFlow(el)) return null;
      const at0 = imageAt(el);
      imgRefused = false;
      el.at = slot;
      render();
      if (lastLayout && (lastLayout.held || []).includes(el.kind)) {
        el.at = at0;
        imgRefused = true;
        render();
      }
      return { at: imageAt(el), moved: imageAt(el) === slot, frame: frameOf(el) };
    },
    supportSelected: (kind) => insetSel === (kind || 'photo'),
    insetSelected: () => insetSel,
    selectSupport: (on, kind) => {
      const k = kind || 'photo';
      insetSel = on && insets[k] ? k : null;
      if (!insetSel) adjusting = false;
      syncImageControls();
      render();
    },
    // The second editing mode, as the toolbar's toggle sets it.
    setSupportAdjust: (on, kind) => {
      const k = kind || 'photo';
      if (!insets[k]) return null;
      insetSel = k;
      select(-1);
      setAdjust(!!on);
      syncImageControls();
      render();
      return adjusting;
    },
    supportAdjusting: () => adjusting,
    clearSupportImage: (kind) => {
      const k = kind || 'photo';
      insets[k] = null;
      if (insetSel === k) { insetSel = null; adjusting = false; }
      syncImageControls();
      render();
    },
    // Move the frame to a point, through the same guard rails a drag uses.
    // The x is ignored: horizontally the frame belongs to the composition.
    moveSupport: (x, y, kind) => {
      const el = insets[kind || 'photo'];
      if (!el || !el.placed) return null;
      const spot = placeFrame(x, y, el.w, el.h, imageKeepOut(el));
      if (spot) { el.x = spot.x; el.y = spot.y; }
      render();
      return { frame: frameOf(el), blocked: !spot };
    },
    // Resize from a corner, as a handle drag does.
    resizeSupport: (corner, dx, dy, kind) => {
      const el = insets[kind || 'photo'];
      const ok = resizeFrame(el, corner, dx, dy, imageKeepOut(el));
      render();
      return { frame: frameOf(el), blocked: !ok };
    },
    panSupport: (dx, dy, kind) => {
      const el = insets[kind || 'photo'];
      if (!el || !frameOf(el)) return null;
      const f = frameOf(el);
      panBy(el, { minX: f.x0, maxX: f.x1, minY: f.y0, maxY: f.y1 },
            dx, dy, el.panX, el.panY);
      render();
      return { panX: el.panX, panY: el.panY };
    },
    // Bubbles. addBubble resolves after decode and render, because a file
    // dialog cannot be driven headlessly.
    bubbles: () => bubbles.map((b, i) => (b ? {
      i, cx: b.cx, cy: b.cy, r: BUBBLE_R, zoom: b.scaleMultiplier,
      panX: b.panX, panY: b.panY, w: b.img.naturalWidth, h: b.img.naturalHeight,
    } : null)),
    addBubble: (i, src) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { setBubbleImage(i, img); res(); };
      img.onerror = rej;
      img.src = src;
    }),
    removeBubble,
    moveBubble: (i, cx, cy) => {
      placeBubble(i, cx, cy, keepOut(lastLayout));
      render();
      return bubbles[i] ? { cx: bubbles[i].cx, cy: bubbles[i].cy } : null;
    },
    setBubbleZoom,
    setBubblePan: (i, px, py) => {
      if (!bubbles[i]) return null;
      bubbles[i].panX = px; bubbles[i].panY = py; render();
      return { panX: bubbles[i].panX, panY: bubbles[i].panY };
    },
    selectBubble: (i) => { select(i); render(); },
    setAdjust: (on) => { setAdjust(on); render(); },
    selection: () => ({ selected, adjusting }),
    textBoxes: () => textBoxes(chooseLayout()),
    logoRect,
    bubbleLegal: (i, cx, cy) => bubbleLegal(i, cx, cy, keepOut(chooseLayout())),
    bubbleNote: () => bubbleNote.textContent,
    bgPan: () => (photo ? { panX: photo.panX, panY: photo.panY, zoom: photo.scaleMultiplier } : null),
    LOGOS: LOGOS.map((l) => ({ ...l })),
    // The STORED state: null means automatic, which is what a new card is.
    logo: () => logoKey,
    // What is actually DRAWN, the way `eyebrowResolved` answers for the
    // eyebrow. The suite reads this, and reads the mark's own pixels off the
    // canvas beside it -- state is not a picture.
    logoResolved,
    logoAuto: () => logoAuto,
    logoMarkRect: () => logoMarkRect(lastLayout),
    setLogo,
    INKS: TEXT_INKS.map((c) => ({ ...c })),
    EYEBROW_INKS: EYEBROW_INKS.map((c) => ({ ...c })),
    // The STORED colour: null means automatic, which is what a new card is.
    ink: () => ink,
    // What is actually DRAWN. The suite reads this and reads the type's own
    // pixels off the canvas beside it -- state is not a picture.
    inkResolved,
    inkAuto: () => inkAuto,
    setInk,
    // The six approved grounds, and which one is on.
    BACKGROUNDS: BACKGROUNDS.map((b) => ({ ...b })),
    bg: () => bgKey,
    setBg,
    bgReady,
    // Both picks, handed back at once -- the suite drives the real triggers
    // and checks this cleared rather than calling it.
    releasePicks,
    eyebrowInk: () => eyebrowInk,
    eyebrowResolved,
    setEyebrowInk,
    inkRatio: () => lastInkRatio,
    // The rows from the LAST RENDER, so the suite can assert the numbers on a
    // card whose palette the note is not allowed to nag about. Recomputing
    // them here would sample a canvas that already has the type on it --
    // the trap syncInkNote()'s own placement exists to avoid.
    inkRows: () => (lastInkRows || []).map((r) => ({ ...r })),
    inkNote: () => inkNote.textContent,
    exportURL: exportData,
    defaults: { ...DEFAULT_HEAD },
    caps: () => ({ ...CAP }),
    baseSpace, wordAdvance, wordSpacingPx, measureLine,
    // Lets the harness exercise the no-native-word-spacing path.
    forceFallback: (on) => { CAP.wordSpacing = on ? false : CAP.wordSpacingNative; render(); },
  };

  syncGradientEnabled();

  if (window.ResizeObserver) new ResizeObserver(syncScale).observe(canvas);
  window.addEventListener('resize', syncScale);

  buildUploadSlot();
  buildLogoRow();
  buildBgRow();
  buildInkRows();
  syncInkVars();
  buildBubbleControls();
  syncMemeControls();
  wireProofreading();
  wireImageControls();
  render();
  // Taken after the page's own markup has been read into the card and before
  // anything can have been typed: this is the template every new card starts
  // from, whichever style it is.
  pristineDoc = getState();
})();
