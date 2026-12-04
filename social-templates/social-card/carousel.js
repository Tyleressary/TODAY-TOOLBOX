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

  // Every style the carousel will have. Only Headline, Quote and Text have a
  // layout and a toolbar today; the rest are listed from the start so the
  // workspace is never rearranged to make room for them, and each says what
  // it is waiting for rather than pretending to work.
  const STYLES = [
    { key: 'headline', name: 'Headline', ready: true },
    { key: 'quote', name: 'Quote', ready: true },
    { key: 'text', name: 'Text', ready: true },
    { key: 'listicle', name: 'Listicle', ready: false, phase: 'Phase 3' },
    { key: 'meme', name: 'Meme', ready: false, phase: 'Phase 3' },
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
      st.shown, st.grad, st.pickedColour, st.filename, panel(st.photo),
      st.bubbles.map((b) => (b ? [panel(b), Math.round(b.cx), Math.round(b.cy)] : null)),
      // The supporting image, so adding, moving, resizing or reshaping one
      // commits a provisional card the way any other edit does.
      st.image ? [panel(st.image), st.image.shape, st.image.at,
                  Math.round(st.image.x), Math.round(st.image.y),
                  Math.round(st.image.w)] : null,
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
    styles: STYLES,
    signature,
    emptyDoc,
    thumbBg: '#c9edfa',
    onRendered: (fn) => { window.__cardRendered = fn; },
  });
})();
