/* Social placements — where a platform cuts a card, in the card's own
 * coordinates.
 *
 * A card is drawn once, at its own dimensions, and then shown by a platform
 * in a frame of some OTHER shape. This says what each placement does to it,
 * and turns the one that CROPS into a rectangle the engines can design
 * against.
 *
 * It exists for a single caller, and that caller is the whole point of it:
 * `social-templates/food/card-core.js` places the Cooking Club lockup
 * relative to `visible('ig-grid', W, H).x0` rather than to the card's own
 * edge. The profile grid draws a 4:5 card at 3:4, keeping the full height
 * and taking 37.5px off each side; the lockup's ink used to start at 20, so
 * 17.5px of the official mark was cut off in the grid. With the number
 * derived here instead of typed there, the corner says WHY it is where it
 * is, and a card of another shape would get the right answer from the same
 * table.
 *
 * Nothing here is typed in that can be derived. A crop is a centre crop to
 * the placement's aspect, computed from the card's own size.
 *
 * WHAT THIS USED TO DO. It also fed an on-screen Placement panel — guides
 * over the canvas, a crop preview and a question before a download — which
 * was removed by request. The half that served it went with it: `safe()`,
 * `check()`, `warning()`, and the interface insets for Reels and Stories,
 * whose published figures could not be checked against a primary source and
 * were labelled as assumptions rather than stated as fact. All of it is in
 * the history if the guides are ever wanted back; do not rebuild it from
 * memory.
 */
window.SafeAreas = (() => {
  'use strict';

  const PLACEMENTS = [
    {
      id: 'none',
      name: 'No placement',
      // The card as it is drawn and exported. No crop.
      fit: 'none',
    },
    {
      id: 'ig-feed',
      name: 'Instagram feed',
      // A 4:5 post is the tallest the feed accepts and is shown whole, so
      // for this toolbox's cards the feed crops nothing. The card's own
      // approved margins are the only protection it needs.
      fit: 'none',
    },
    {
      id: 'ig-grid',
      name: 'Instagram profile grid',
      // The profile grid draws every thumbnail at 3:4. A 4:5 card is WIDER
      // than that relative to its height, so the full height is kept and
      // the sides are trimmed: at 1200x1500 the visible strip is
      // 1500 * 3/4 = 1125 wide and 37.5px goes off each edge.
      fit: 'crop',
      aspect: 3 / 4,
    },
    {
      id: 'fb-feed',
      name: 'Facebook feed',
      // Facebook's feed also shows a 4:5 image whole; taller than that is
      // what it crops. Same arithmetic as the Instagram feed, and listed
      // separately so a destination can be named.
      fit: 'none',
    },
  ];

  const byId = {};
  for (const p of PLACEMENTS) byId[p.id] = p;
  function get(id) { return byId[id] || byId.none; }

  const rect = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 });

  // What the viewer SEES of a W x H card, in the card's own coordinates.
  // A crop is a centre crop to the placement's aspect; everything else
  // shows the whole card.
  function visible(id, W, H) {
    const p = get(id);
    if (p.fit !== 'crop') return rect(0, 0, W, H);
    const want = p.aspect;
    if (W / H > want) {                      // card is wider: trim the sides
      const w = H * want;
      const cut = (W - w) / 2;
      return rect(cut, 0, W - cut, H);
    }
    const h = W / want;                      // card is taller: trim top/bottom
    const cut = (H - h) / 2;
    return rect(0, cut, W, H - cut);
  }

  return { PLACEMENTS, get, visible };
})();
