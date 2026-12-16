/* The Cooking Club workspace.
 *
 * The rail is assets/carousel.js, the same component the Carousel Builder
 * runs on. What is here is only what belongs to THIS engine: its two styles,
 * the flattening that decides "the user started working on this card", the
 * blank template, and the one behaviour the Builder has no need for --
 * continuing an overflowing recipe onto a new card.
 *
 * Duplicate and reorder are enabled here and nowhere else. They are the
 * component's, written once; the Builder simply does not ask for them, so
 * its rail is exactly what it always was.
 */
(() => {
  'use strict';

  const card = window.__food;
  if (!card || !window.Carousel) return;

  const STYLES = [
    { key: 'headline', name: 'Headline', ready: true },
    { key: 'recipe', name: 'Recipe', ready: true },
    { key: 'cover', name: 'Cover', ready: true },
  ];

  // The engine already flattens its own state, both layouts in one place:
  // only it knows what a Cooking Club card holds.
  const signature = (st) => card.signature(st);

  // The blank template. A new card of either style starts from the engine's
  // own start-up document for that style, so nothing of the card being
  // edited comes with it.
  const emptyDoc = (blank) => blank;

  const api = window.Carousel.create({
    engine: card,
    styles: STYLES,
    signature,
    emptyDoc,
    thumbBg: '#fff6ea',
    // The drawer this workspace's series is kept in. The two workspaces
    // name different ones: a Cooking Club series and a Builder series are
    // different work and must not overwrite each other.
    store: 'cooking-club',
    features: { duplicate: true, reorder: true },
    onRendered: (fn) => { window.__cardRendered = fn; },
  });
  window.__carousel = api;

  // A recipe too long for its card continues onto another one, through the
  // workspace rather than through a pager of its own: the overflow rows are
  // taken off this card and become a new Recipe card beside it, which is
  // the same thing the writer would do by hand.
  const contBtn = document.getElementById('continueBtn');
  if (contBtn) {
    contBtn.addEventListener('click', () => {
      const spill = card.recipe.spill();
      if (!spill || !spill.length) return;
      api.addCard('recipe');
      card.recipe.setRecipe(spill);
    });
  }

  // The headline card is typed on the canvas and a recipe is entered in its
  // panel, so the hint under the card has to say which.
  const hint = document.getElementById('editHint');
  const HINTS = {
    headline: 'Click the headline on the card to edit it. Drag the card to move the photo.',
    recipe: 'Enter the recipe in the panel; the card updates as you type.',
    cover: 'Drop a photo on a tile or add it in the panel. Drag a tile to reposition its photo.',
  };
  if (hint) {
    const sync = () => { hint.textContent = HINTS[card.cardStyle()] || HINTS.headline; };
    const wrapped = window.__cardRendered;
    window.__cardRendered = () => { sync(); if (wrapped) wrapped(); };
    sync();
  }
})();
