/* The Carousel Builder's workspace.
 *
 * The rail itself lives in assets/carousel.js, shared with Cooking Club.
 * What is here is only what belongs to THIS engine: the five styles, the
 * flattening that decides "the user started working on this card", and the
 * blank template. No features are enabled, so this rail is exactly the one
 * it has always been -- no duplicate button, no reorder controls -- which
 * the suites check.
 */
(() => {
  'use strict';

  const card = window.__card;
  if (!card || !window.Carousel) return;

  // Every style the carousel has. Listicle was here too, waiting for Phase
  // 3; it is gone rather than finished, because a list is four formats of
  // the Text card's body and not a template of its own, so there was
  // nothing left for the button to start that the Text card does not
  // already start.
  const STYLES = [
    { key: 'headline', name: 'Headline', ready: true },
    { key: 'quote', name: 'Quote', ready: true },
    { key: 'text', name: 'Text', ready: true },
    { key: 'meme', name: 'Meme', ready: true },
  ];

  // What makes a document itself, flattened. Committing on "the user started
  // working" is ONE comparison against this rather than a list of listeners:
  // the state the engine hands back is the same one the workspace already
  // stores, so typing, an upload, a bubble, a colour, the logo, a gradient
  // slider, alignment, placement, a show toggle and the proofreader's Accept
  // all move it -- including controls a hand-written list would miss, and
  // anything added to the card later. A render that is not an edit -- a font
  // landing, a resize, a selection -- leaves it identical.
  function signature(st) {
    const panel = (x) => (x ? [x.img ? x.img.src.length : 0,
                               x.img ? x.img.src.slice(-24) : '',
                               x.scaleMultiplier, x.panX, x.panY] : null);
    return JSON.stringify([
      st.cardStyle, st.text, st.headKey, st.align, st.ink, st.eyebrowInk, st.logoKey,
      // Choosing a background is an edit, so it commits a provisional card
      // the way typing or an upload does.
      st.bgKey,
      st.shown, st.grad, st.pickedColour, st.filename, panel(st.photo), st.listStyle,
      // Moving the text card's block is an edit, so it commits a provisional
      // card the way typing or a colour does -- the fault the Social Comment
      // and `cbColour` each walked into in turn.
      st.textPlace,
      st.bubbles.map((b) => (b ? [panel(b), Math.round(b.cx), Math.round(b.cy)] : null)),
      // The supporting image, so adding, moving, resizing or reshaping one
      // commits a provisional card the way any other edit does.
      // Both pictures. The screenshot was missed when the second slot was
      // added, so a Social Comment put on a provisional card did not
      // commit it and was dropped by the next selection.
      ...[st.image, st.social].map((x) => (x
        ? [panel(x), x.shape, x.at, Math.round(x.x), Math.round(x.y), Math.round(x.w)]
        : null)),
      // The meme card. Its panels and its captions have to be in here or a
      // provisional Meme card would not commit when a photograph is dropped
      // into a panel, a caption is moved or the arrangement is changed --
      // and would then be dropped by the next selection.
      st.memeLayout,
      st.memePanels.map(panel),
      st.memeCaps,
      // Commercial Break: without this a photograph dropped in its frame,
      // or cropped in place, would not commit a provisional card and the
      // next selection would drop the lot.
      panel(st.cbPhoto),
      // And its colour, or choosing a preset on a provisional card would
      // not commit it and the next selection would throw the card away.
      st.cbColour,
      // The Quote card's bordered image: its own picture, its own crop and
      // WHERE IT SITS, for the reason above -- `st.text` already carries the
      // quote and the eyebrow, and `st.shown` the eyebrow's switch. Its size
      // is the template's and never varies, so there is nothing of it here.
      st.cbqInset
        ? [panel(st.cbqInset), Math.round(st.cbqInset.x), Math.round(st.cbqInset.y)]
        : null,
    ]);
  }

  // The blank template: the same reset as a new card, with every text field
  // cleared so the placeholders show through. One function, so no field can
  // be remembered in one path and forgotten in another -- "no text, images,
  // logo settings or formatting from the deleted card" is a single statement
  // here rather than a list to keep in step.
  function emptyDoc(blank) {
    Object.keys(blank.text).forEach((k) => { blank.text[k] = ''; });
    blank.headPristine = true;
    return blank;
  }

  window.__carousel = window.Carousel.create({
    engine: card,
    // The styles this WORKSPACE offers, which is not the same as the styles
    // the engine supports: the engine knows a Commercial Break card, and
    // only the Franchises workspace lists it. A brand that names its own
    // takes them; with none, these four.
    styles: (window.__brand && window.__brand.styles) || STYLES,
    // Passed straight through: a workspace that declares franchises is given
    // the two dropdowns, and one that does not keeps the tiles.
    franchises: (window.__brand && window.__brand.franchises) || null,
    signature,
    emptyDoc,
    thumbBg: '#c9edfa',
    // The drawer this workspace's series is kept in. Every workspace names
    // its own: a Cooking Club series, a Builder series and a Jenna &
    // Sheinelle series are different work and must not overwrite each
    // other. The brand names it, which is what lets this one adapter serve
    // both brands rather than being copied for the second.
    store: (window.__brand && window.__brand.store) || 'carousel-builder',
    onRendered: (fn) => { window.__cardRendered = fn; },
  });
})();
