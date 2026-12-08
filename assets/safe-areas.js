/* Social safe areas — one implementation, every template.
 *
 * A card is drawn once, at its own dimensions, and then shown by a platform
 * in a frame of some OTHER shape. Two things can happen to it there: the
 * platform CROPS it to fit, or it CONTAINS it and lays its own interface
 * over the result. This file is the single place that says which, for each
 * placement, and turns it into rectangles in the CARD's own coordinates so
 * that every engine can draw a guide, check an element and warn with one
 * set of numbers.
 *
 * Nothing here is typed in that can be derived. A crop is a centre crop to
 * the placement's aspect, computed from the card's own size, so the same
 * table is right for a 1200x1500 card and for anything else the toolbox
 * grows later.
 *
 * WHAT IS EXACT AND WHAT IS NOT. `exact: true` means the geometry is
 * arithmetic: the aspect is documented, the crop follows from it, and the
 * result can be proved on paper. `exact: false` means the shape is right
 * but the interface insets rest on published third-party figures that could
 * not be checked against a primary source -- they are the most conservative
 * of the ones found, every caller shows the `note` beside them, and they
 * are not to be presented as specification. Meta publishes safe-zone
 * percentages for ADS; the guides that restate them disagree with each
 * other (14/35/6 per cent in some 2026 guides, 108/320/60/120px in others),
 * so the larger set is used and labelled.
 */
window.SafeAreas = (() => {
  'use strict';

  const PLACEMENTS = [
    {
      id: 'none',
      name: 'No placement',
      short: 'Off',
      exact: true,
      // The card as it is drawn and exported. No crop, no interface.
      fit: 'none',
    },
    {
      id: 'ig-feed',
      name: 'Instagram feed',
      short: 'IG feed',
      exact: true,
      // A 4:5 post is the tallest the feed accepts and is shown whole, so
      // for this toolbox's cards the feed crops nothing. The card's own
      // approved margins are the only protection it needs.
      fit: 'none',
    },
    {
      id: 'ig-grid',
      name: 'Instagram profile grid',
      short: 'IG grid',
      exact: true,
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
      short: 'FB feed',
      exact: true,
      // Facebook's feed also shows a 4:5 image whole; taller than that is
      // what it crops. Same arithmetic as the Instagram feed, and listed
      // separately so a writer can pick the destination they mean.
      fit: 'none',
    },
    {
      id: 'ig-reels',
      name: 'Instagram Reels',
      short: 'Reels',
      exact: false,
      note: 'Assumed: a 4:5 card is letterboxed into 9:16 and the interface '
          + 'insets are the most conservative published figures (14% top, '
          + '35% bottom, 6% sides), from third-party guides restating Meta’s '
          + 'ads safe zones rather than from a primary source.',
      // CONTAIN, not crop: a 4:5 card placed in a 9:16 frame is scaled to
      // the width and centred, so nothing is cut -- but the interface sits
      // over the bottom of the frame, and on this card that lands well
      // inside the artwork.
      fit: 'contain',
      aspect: 9 / 16,
      ui: { top: 0.14, bottom: 0.35, left: 0.06, right: 0.06 },
    },
    {
      id: 'ig-stories',
      name: 'Instagram Stories',
      short: 'Stories',
      exact: false,
      note: 'Assumed: a 4:5 card is letterboxed into 9:16 and the interface '
          + 'insets are the most conservative published figures (14% top, '
          + '35% bottom, 6% sides), from third-party guides restating Meta’s '
          + 'ads safe zones rather than from a primary source.',
      fit: 'contain',
      aspect: 9 / 16,
      ui: { top: 0.14, bottom: 0.35, left: 0.06, right: 0.06 },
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

  // What is both visible AND clear of the platform's own interface. For a
  // CONTAIN placement the card is letterboxed into the frame, so the frame's
  // percentages are mapped back onto the card: the frame is as wide as the
  // card and taller, the card is centred in it, and only the part of each
  // interface band that reaches the artwork counts.
  function safe(id, W, H) {
    const p = get(id);
    const vis = visible(id, W, H);
    if (!p.ui) return vis;
    const frameW = W;                        // contain: fitted to the width
    const frameH = W / p.aspect;
    const offY = (frameH - H) / 2;           // where the card sits in the frame
    const top = Math.max(vis.y0, p.ui.top * frameH - offY);
    const bottom = Math.min(vis.y1, frameH - p.ui.bottom * frameH - offY);
    const left = Math.max(vis.x0, p.ui.left * frameW);
    const right = Math.min(vis.x1, frameW - p.ui.right * frameW);
    return rect(left, Math.max(0, top), right, Math.min(H, bottom));
  }

  // Which of the card's protected elements are not wholly inside the safe
  // area, and by how much. `rects` is [{ name, x0, y0, x1, y1 }] -- each
  // engine names its own, because only it knows what a block is called.
  // Half a pixel of overhang is not a fault anyone can see; a whole one is.
  const TOL = 1;
  function check(rects, id, W, H) {
    const s = safe(id, W, H);
    const out = [];
    for (const r of rects || []) {
      if (!r) continue;
      const over = {
        left: s.x0 - r.x0, right: r.x1 - s.x1,
        top: s.y0 - r.y0, bottom: r.y1 - s.y1,
      };
      const worst = Math.max(over.left, over.right, over.top, over.bottom);
      if (worst > TOL) out.push({ name: r.name, by: Math.round(worst), over });
    }
    return out;
  }

  // One sentence a card can show. Null when there is nothing to say, which
  // is the common case and must stay silent. The engines name their blocks
  // in lower case -- "the dek", "the recipe copy" -- so that a list of them
  // reads as a sentence; the capital goes on here, once.
  function warning(rects, id, W, H) {
    const bad = check(rects, id, W, H);
    if (!bad.length) return null;
    const names = [...new Set(bad.map((b) => b.name))];
    const p = get(id);
    const what = names.length === 1 ? names[0]
      : names.length === 2 ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    const s = `${what} ${names.length === 1 ? 'falls' : 'fall'} outside the `
            + `${p.name} safe area by up to ${Math.max(...bad.map((b) => b.by))}px.`;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  return { PLACEMENTS, get, visible, safe, check, warning };
})();
