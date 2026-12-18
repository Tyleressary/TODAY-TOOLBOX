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
    styles: [
      { key: 'commercial', name: 'Commercial Break', ready: true },
    ],
  };
})();
