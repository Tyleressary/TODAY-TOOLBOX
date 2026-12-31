/* TODAY with Jenna & Sheinelle — the brand record for the card engine.
 *
 * This is the WHOLE of what makes a Jenna & Sheinelle card different from a
 * Carousel Builder one. `app.js` is the same file, unforked: it reads
 * `window.__brand` for the faces, the gradient's target palette, the card's
 * own background grounds, the lockup and the meme caption boxes, and with no
 * record at all every expression in it is the literal it replaced — which is
 * what keeps the TODAY cards' recorded hashes byte-identical.
 *
 * It owns no GEOMETRY, and that is measured rather than assumed. The
 * supplied reference sheet is sixteen 1200x1500 tiles — four content types
 * across Place and Align — carrying this engine's own placeholder copy
 * ("…at 65pt for Long Headlines and Keep Extended Headline Treatments
 * Within Four Lines Maximum"), so the layouts are the ones already
 * shipping. Measured against it: the ground is rgb(201,237,251), which is
 * CARD_BG itself, and a bottom-placed card's dek inks to y1340 where the
 * TODAY card's reaches 1331. Same card, different brand.
 *
 * This file must load BEFORE app.js, which reads the record at boot.
 */
(() => {
  'use strict';

  // The Adobe Fonts kit's own family name. Canvas text is normally
  // self-hosted here precisely so an export cannot depend on a network
  // fetch; this family cannot be, so app.js gates its first render AND its
  // export on document.fonts, and reports any face the kit did not serve
  // rather than drawing a substitute and calling it correct.
  const NEULIS = "'neulis-neue'";

  // THE WEIGHTS ARE THE REFERENCE SHEET'S OWN, which names one at each size:
  // Black at 90 for a standard headline, Bold at 65 for a long one; Extra
  // Bold at 90 for a short quote, Bold at 60 for a long one; Light at 50 for
  // the dek. So weight TRAVELS WITH THE SWEPT SIZE, which the TODAY cards do
  // not do — there one weight serves the whole 90→65 sweep.
  //
  // The rule is the sheet's own distinction and not a curve invented to join
  // two points: the heavier weight belongs to the DESIGN size, and copy long
  // enough to have been stepped down is the "long" treatment the sheet sets
  // in Bold.
  const BLACK = 900;      // Neulis Neue Black
  const EXTRA = 800;      // Neulis Neue Extra Bold
  const BOLD = 700;       // Neulis Neue Bold
  const LIGHT = 300;      // Neulis Neue Light

  window.__brand = {
    key: 'jenna-sheinelle',
    // Its own drawer in the shared store, so a Jenna & Sheinelle series and
    // a Carousel Builder series never overwrite one another.
    store: 'jenna-sheinelle',
    sans: NEULIS,
    serif: NEULIS,          // this brand sets everything in the one family
    sansLabel: 'Neulis Neue',

    // What the kit actually serves, which is what the Emphasis buttons are
    // allowed to ask for. The web project was republished with Light 300,
    // Extra Bold 800 and Black 900 added, so the family's heaviest is Black
    // now; Bold on a Black headline is still refused, because boldWeight()
    // never returns lighter than the block's own.
    // ITALIC IS STILL 400 AND 700 ONLY. A writer italicising a Light dek or
    // a Black headline gets the browser's own slant, which is the one gap
    // left in this family.
    sansMaxWeight: BLACK,
    sansItalic: true,

    weights: {
      head: BLACK, textHead: BLACK, quote: EXTRA, dek: LIGHT,
      eyebrow: BOLD, source: BOLD, caption: BOLD, memeCap: BOLD,
    },
    // SOLVED AGAINST THE REFERENCE SHEET'S OWN LINE WIDTHS, by fitting the
    // tracking that reproduces each measured ink width at the size and
    // weight the sheet names. The TRACKING came back as this card's own,
    // which is worth knowing -- 0.0095 against its 0.01 on the headline
    // (four lines fitted to 918.3/916.5/1003.1/885.1 against the measured
    // 919/919/1002/883), 0.0349 against 0.04 on the eyebrow (299.0 against
    // 299), -0.025 against -0.02 on the dek. What did NOT carry over is the
    // WORD SPACE: the TODAY blocks add 0.21em to every space, which on this
    // face puts a headline line about 9% over and costs a word a line. Null
    // is the face's own advance, and it is what the sheet measures.
    //
    // The headline's 0.004 is the one departure from its solved 0.0095, and
    // it is the card's 1000px measure talking: the sheet's own widest line
    // inks 1002 in a 1000 box -- its layout box is a few pixels wider than
    // the card's -- so at 0.0095 that line does not fit and the copy takes
    // a fifth line. 0.004 is the largest tracking at which the sheet's own
    // four-line break is reproduced in the box the card actually has.
    spacing: {
      // RE-SOLVED against the real faces once the kit carried them. Each is
      // the tracking that reproduces the reference sheet's own measured ink
      // widths at the size AND WEIGHT the sheet names -- so a value is only
      // trustworthy once the weight it belongs to is actually served, which
      // is why these moved when Light, Extra Bold and Black arrived.
      //
      // Solved, with the fit in brackets:
      //   head 65 Bold        0.0095  (919/919/1002/883 -> 918/917/1003/885)
      //   head 90 Black      -0.0017  (684 -> 684)
      //   quote both sizes    0.0015  (1030/839 at 60 Bold, 801/940/1002 at
      //                                90 Extra Bold, worst miss 15px)
      //   dek 50 Light       -0.0281  (756/755 -> 768/743)
      //   eyebrow 38 Bold     0.0349  (299 -> 299)
      //   source 38 Bold      0.0429  (209 -> 209)
      //   caption 30 Bold     0.0490  (523 -> 523)
      //
      // HEAD KEEPS 0.004 rather than either of its own two answers, and that
      // is the card's 1000px measure talking, not a compromise for its own
      // sake: the sheet's widest 65pt line advances 999.0 at 0.004 and
      // 1002.6 at 0.006, so 0.004 is the ceiling at which its four-line
      // break survives in the box the card has. At 90 Black that is 0.0057em
      // looser than solved -- 7.7px on a 684px line, 1.1% -- which is inside
      // the slop of measuring a JPEG and not worth a second mechanism to
      // make tracking travel with size the way weight does.
      // textHead takes the Black answer outright, because it is Black at
      // every size it sets and no box caps it.
      head: { tracking: 0.004, wordSpace: null },
      textHead: { tracking: -0.0017, wordSpace: null },
      eyebrow: { tracking: 0.0349, wordSpace: null },
      dek: { tracking: -0.0281, wordSpace: null },
      quote: { tracking: 0.0015, wordSpace: null },
      source: { tracking: 0.0429, wordSpace: null },
      caption: { tracking: 0.049, wordSpace: null },
    },

    headWeightAt: (size) => (size >= 90 ? BLACK : BOLD),
    quoteWeightAt: (size) => (size >= 90 ? EXTRA : BOLD),
    // The sheet floors a long quote at 60 where the TODAY card floors at 65.
    quoteMin: 60,

    // Every face the canvas measures with, checked after loading: a weight
    // the kit was published without is REPORTED, never silently substituted.
    fontProbes: [
      `${BLACK} 100px ${NEULIS}`, `${EXTRA} 100px ${NEULIS}`,
      `${BOLD} 100px ${NEULIS}`, `${LIGHT} 100px ${NEULIS}`,
      `400 100px ${NEULIS}`,
      `italic 400 100px ${NEULIS}`, `italic ${BOLD} 100px ${NEULIS}`,
    ],

    // THE FOUR APPROVED GRADIENT COLOURS, and nothing else. The ramp runs
    // from the card's own ground to the PURE swatch, which is why Strength
    // defaults to 1: measured on the reference, the foot of the card is
    // rgb(196,103,147) against Rose's #C46693 — the swatch itself, not a
    // blend toward it. Height is solved the same way: the ramp lifts off the
    // flat ground at y≈730 of 1500, so 1 - 730/1500.
    swatches: [
      { key: 'orange', name: 'Orange', hex: '#ea6f30' },
      { key: 'red', name: 'Red', hex: '#c33d31' },
      { key: 'rose', name: 'Rose', hex: '#c46693' },
      { key: 'plum', name: 'Plum', hex: '#734a70' },
    ],
    gradDefaults: { strength: 1, height: 0.513, swatch: 'rose' },

    // THE SAME FOUR COLOURS AS FLAT GROUNDS, which is what `hex` is for: the
    // TODAY workspace draws six supplied 1200x1500 JPEGs, and this brand has
    // no such artwork and needs none -- a solid colour has nothing to fetch,
    // so `bgImg()` is null, `bgReady()` is true and an export never waits on
    // one. THE KEYS ARE THE SWATCHES' OWN, which is what makes "the gradient's
    // palette" checkable rather than asserted: a colour added to one list and
    // not the other is a visible mismatch.
    //
    // THE SCRIM SWITCHES ITSELF OFF over a ground, and the writer's Strength
    // and Height are KEPT -- `gradientOn()` already ends `&& !bgOn()` and
    // `syncGradientEnabled()` derives both sliders from it, so a photograph
    // coming back restores exactly what was set. The two are alternatives at
    // paint time and never in state.
    //
    // THE TYPE AND THE LOCKUP PICK THEMSELVES against one, through the same
    // `bgChosen()` gate the six TODAY grounds use, and the answer it gives is
    // this brand's OWN recorded one rather than a new rule -- measured with
    // the engine's `contrast()` over these flat fills, charcoal wins on Orange
    // (3.66 against white's 3.08) and white wins on Red, Rose and Plum, which
    // is exactly what `memeBoxes` below already says of the same four. White
    // clears the 3:1 bar on all four, so the lockup never flips -- including
    // on a TEXT card, where the colour mark's own 1.15-1.68 on these grounds
    // is correctly overridden.
    backgrounds: [
      { key: 'orange', name: 'Orange', hex: '#ea6f30' },
      { key: 'red', name: 'Red', hex: '#c33d31' },
      { key: 'rose', name: 'Rose', hex: '#c46693' },
      { key: 'plum', name: 'Plum', hex: '#734a70' },
    ],

    // TWO LOCKUPS, white and full colour, so the choice IS shown — the
    // engine builds the row off this list alone and hides it only while
    // `LOGOS.length < 2`, which is the "a control with one answer can only
    // make the card wrong" rule this record used to answer with one mark.
    // The note that stood here said a dark version would be needed to bring
    // the choice back; the colour mark is that version, and it is the
    // LIGHT-BACKGROUND answer — measured, white still wins on every dark
    // photograph (19.33:1 over black against the colour mark's 4.93).
    //
    // WHITE IS FIRST AND THAT IS LOAD-BEARING, not alphabetical: `app.js`
    // reads `LOGOS[0]` as the brand's primary — what automatic resolves to
    // with no photograph, and what it falls back to when white can still be
    // read — and `LOGOS[1]` as the alternate it may flip to. White first is
    // what keeps all sixteen reference tiles reproduced exactly.
    //
    // The ONE exception is the TEXT card, which takes the LAST mark in this
    // list, exactly as the TODAY card's own text card takes black: that
    // card has no photograph and no scrim, so its type and its lockup sit
    // on the pale `CARD_BG` where white measures **1.14:1** and the colour
    // mark **3.45:1**. That is a deliberate departure from the reference
    // sheet, which sets white on all sixteen tiles, and it is the one
    // default card this second lockup moved.
    //
    // BOTH FILES SHARE ONE BOX RATIO and must go on doing so.
    // `logoRect()` derives the drawn height from the RESOLVED mark's own
    // natural size, so a resupplied file of other proportions would move the
    // composition every time the mark flipped. `build-logo.py` is where that
    // is enforced and explained, and it asserts it.
    logos: [
      { key: 'white', name: 'White', file: 'jenna-sheinelle/logo-white.png' },
      { key: 'colour', name: 'Colour', file: 'jenna-sheinelle/logo-colour.png' },
    ],
    // The chips' accessible name. Without it they would read "Colour TODAY
    // logo" on a page whose mark is not the TODAY one; with no record at
    // all `app.js` says TODAY, which is what the unbranded page wants.
    logoName: 'Jenna & Sheinelle',
    // Measured off the sheet: the ink spans x 498..700, i.e. 203 wide,
    // centred on the card's own axis (599 against 600). The height is
    // derived from the file's aspect, never given, so nothing is stretched.
    logoWidth: 203,
    // Card edge to the mark, the same at either end: ink y 55..144 at the
    // head, y 1366..1455 at the foot, so 45 off the bottom and 55 off the
    // top. 49 is the TODAY card's own margin and sits between the two.
    logoMargin: 49,
    // THE MARK SITS OPPOSITE THE TYPE, derived from Place rather than
    // chosen: copy at the foot puts it at the head and copy at the head puts
    // it at the foot. Centre has no end to be opposite to and keeps the foot.
    logoOpposite: true,

    // White plus the four gradient colours, per panel. app.js picks the ink
    // for each by measured contrast, so charcoal stays on White and Orange
    // and the three darker fills take white type.
    memeBoxes: [
      { key: 'white', name: 'White', hex: '#ffffff' },
      { key: 'orange', name: 'Orange', hex: '#ea6f30' },
      { key: 'red', name: 'Red', hex: '#c33d31' },
      { key: 'rose', name: 'Rose', hex: '#c46693' },
      { key: 'plum', name: 'Plum', hex: '#734a70' },
    ],
  };
})();
