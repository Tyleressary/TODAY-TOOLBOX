/* TODAY Franchises — the brand record for the card engine.
 *
 * Franchises is a WORKSPACE, not a typeface. Where Jenna & Sheinelle swaps
 * the faces, the gradient palette and the lockup, this one changes exactly
 * two things: which STYLES its carousel offers, and which drawer its series
 * is kept in. Everything else — Source Sans 3, the TODAY lockups, the
 * approved gradient — is the engine's own, because a franchise card is a
 * TODAY card with its own layout rather than its own brand.
 *
 * The layout itself lives in `app.js` beside the other four, which is the
 * rule this engine has followed since the Quote card: a style is a layout
 * and a set of blocks, never a second editor.
 *
 * This file must load BEFORE app.js, which reads the record at boot.
 */
(() => {
  'use strict';

  window.__brand = {
    key: 'franchises',
    // Its own drawer, so a Franchises series and a Carousel Builder series
    // never overwrite one another.
    store: 'franchises',
    // THE STYLES THIS WORKSPACE OFFERS. Commercial Break is the first; the
    // others are announced here as they are built, and a style with no
    // layout renders a disabled button rather than a link to nowhere —
    // the same rule the landing page's tiles follow.
    // TWO CARD TYPES. The first was called "Commercial Break" while it was
    // the only one; with a second beside it the workspace is already named
    // that, so the tile has to say which CARD it starts -- Title, the
    // introductory card, and Quote, the answer card that follows it.
    // THE KEYS DID NOT CHANGE, which is this repository's standing rule: a
    // mechanical rename churns every file, every saved record and every
    // recorded hash, and buries the change that mattered. `commercial` is
    // still `commercial`; only the label the team reads has moved.
    // THREE CARD TYPES: Title opens a carousel, Quote answers, and
    // Discussion closes it by asking the audience in. The keys are
    // `commercial`, `cbquote` and `cbdiscussion` and only the LABELS are the
    // team's words, which is this repository's standing rule.
    styles: [
      { key: 'commercial', name: 'Title', ready: true },
      { key: 'cbquote', name: 'Quote', ready: true },
      { key: 'cbdiscussion', name: 'Discussion', ready: true },
    ],
    // COMMERCIAL BREAK IS A WORKSPACE OF FRANCHISES, and this is the first.
    // Each one brings its own card types and, in time, its own layouts and
    // its own contextual controls; what they share is this workspace -- the
    // carousel, the thumbnails, the store, the export -- rather than a page
    // each.
    // `styles` above stays the FLAT list of everything the workspace can
    // render, because that is what the engine, `setState()`'s validation and
    // the stub panel read; this is the grouping the controls show. One list
    // derived from the other would be a second thing to keep in step, so the
    // flat one is written out and the suite checks the two agree.
    franchises: [
      {
        key: 'our-1-question',
        name: 'Our 1 Question',
        styles: [
          { key: 'commercial', name: 'Title', ready: true },
          { key: 'cbquote', name: 'Quote', ready: true },
          { key: 'cbdiscussion', name: 'Discussion', ready: true },
        ],
      },
    ],
  };
})();
