/* TODAY Cooking Club — the Recipe (Ingredients) layout.
 *
 * A LAYOUT of the Cooking Club engine, not an engine of its own: app.js owns
 * the canvas, the card's state envelope and the render dispatch, and calls in
 * here when the live card is a recipe. The corner, the measuring and the wrap
 * are card-core.js, shared with the headline card.
 *
 * The template makes the design decisions. There is no control for the
 * background, the type sizes, the spacing or the dividers, because a recipe
 * card is a content form: the writer enters ingredients and chooses one
 * column or two, and everything else is fixed here.
 *
 * Measured off the supplied 1200x1500 mockup, which is the canvas's own size:
 * ink (54,58,67), the Charcoal already here; rules 3px; quantities on the
 * content margin with the descriptions in a column beside them, the wrapped
 * line aligned to the description. The type scale was solved rather than
 * eyeballed, by the ink width of the mockup's own strings against the real
 * face: title Black 90 (459 against 460), heading Bold 52 (395/396, 588/586,
 * 174/173), ingredient Regular 38 (337/338, 401/403).
 *
 * The margins are NOT the mockup's 240. The brief asked the card to use the
 * canvas better and to follow the Social templates' own safe margins rather
 * than invent one, so the measure is the 1000px box the Carousel's Text card
 * sets copy in, inset 100 each side. That is what buys the two-column layout
 * its width: 460 a column instead of 336.
 */
window.RecipeCard = (() => {
  'use strict';

  const { W, H, SANS, INK, TRI, CORNER_CLEAR, hitsCorner, clamp } = window.FoodCore;

  /* ---------- the card's geometry, all of it fixed ---------- */

  const MARGIN_X = 100;                    // the Social templates' side margin
  const MEASURE = W - 2 * MARGIN_X;        // 1000
  const TOP_DEFAULT = 300;                 // the mockup's title ink top, 304
  const TOP_MIN = 100;                     // the Social templates' top margin
  const FLOOR = 1400;                      // nothing is drawn below this line
  const GUTTER = 80;                       // between the columns: ~2x the type
  const RULE_H = 3;                        // the mockup's own rule

  // The corner is top-LEFT, and this card sets its content on the left
  // margin, so the two meet and the RISE is what has to give. The ceiling is
  // not written out as arithmetic -- it is found with the SAME hitsCorner()
  // every other card's keep-out reads, so the two cannot disagree about
  // where the diagonal is. The box tested is the title's ink grown by
  // CORNER_CLEAR on both sides, which gives the copy the same air off the
  // diagonal that the lockup itself keeps (k on each axis is k x sqrt(2)
  // perpendicular, the logo's own clearance).
  //
  // It was 291 at TRI 351. Growing the corner to 390, so the lockup clears
  // the Instagram grid crop, pushes it to 330 -- and 330 is BELOW the
  // mockup's 300, so the ceiling now sets the default card's framing too
  // rather than only limiting its rise. That is a real cost of the bigger
  // corner and it is recorded rather than hidden: see TOP_START.
  const TOP_CEIL = (() => {
    let y = TOP_MIN;
    while (y < TRI
           && hitsCorner({ x: MARGIN_X - CORNER_CLEAR, y: y - CORNER_CLEAR, w: 0, h: 0 })) y++;
    return y;
  })();

  // Where a recipe that does not need the extra room starts. The mockup
  // says 300; the corner now says no higher than 330, and the corner wins
  // because a title printed on the coral is not a framing choice. Written
  // out rather than left to clamp(v, 330, 300), which returns the right
  // number only because Math.max runs last -- the intent has to be legible
  // if the corner ever changes again.
  const TOP_START = Math.max(TOP_DEFAULT, TOP_CEIL);

  // --amber-100, the brand's own cream. The mockup measures #F8F1E7, which
  // this matches to within seven levels. There is no other background: a
  // recipe card is always this one.
  const CREAM = '#fff6ea';

  const TITLE = { family: SANS, weight: 900, size: 90, tracking: 0, wordSpace: null };
  // The title WRAPS at the card's own measure rather than running off it,
  // and the leading is not a new number: cover.js already sets 0.95 for
  // display type of exactly this spec -- Black 900 at 90 with a floor --
  // so the two cards set a wrapped display headline the same way.
  const TITLE_LEAD = 0.95;
  // A few controlled increments, about 9% apart, and the floor is what
  // makes the hierarchy a rule rather than a hope: 74 is 1.42x the
  // headings' 52, so the title can never read as one of them. It is taken
  // only after the ingredients have reached their OWN floor -- the brief's
  // order, and the order this card already had.
  const TITLE_SIZES = [90, 82, 74];
  const HEADING = { family: SANS, weight: 700, size: 52, tracking: 0, wordSpace: null };
  const ROW = { family: SANS, weight: 400, size: 38, tracking: 0, wordSpace: null };
  const ROW_MIN = 30;                      // the smallest type in the Social system
  const QTY_WEIGHT = 700;

  // Spacing, fixed by the template. Regularised out of the mockup's own,
  // whose row pitch wanders between 42 and 54 and whose rules sit 19/43 and
  // 32/26 from their neighbours.
  const LEAD = 1.05;                       // within one ingredient
  const ROW_GAP = 8;                       // between ingredients
  const HEAD_GAP = 12;                     // under a section heading
  const TITLE_GAP = 70;                    // under the title
  const RULE_ABOVE = 30;
  const RULE_BELOW = 36;

  // The quantity column is derived from the widest quantity on the card, so
  // every description starts at the same x whatever the recipe holds.
  const QTY_GUTTER_EM = 0.5;
  const QTY_MIN_EM = 1.1;
  const BULLET_EM = 0.3;

  /* ---------- mounted state ---------- */

  let ctx = null;
  let core = null;
  let host = null;              // { render, rendered } from the engine
  let editor = null;
  let sizeNote = null;
  let contBtn = null;

  const model = { title: 'Ingredients', sections: [], columns: 1 };
  let lastLayout = null;

  const M = (text, st, size) => core.measureLine(text, st, size);

  /* ---------- quantities ---------- */

  // The self-hosted face carries ½ ¼ ¾ but NOT ⅓ ⅔ ⅛ ⅜ ⅝ ⅞ -- measured, by
  // rendering each against a forced fallback. A missing glyph does not fail
  // loudly; it quietly comes from some other font and exports off-brand
  // type, which is the whole reason these faces are self-hosted. So every
  // fraction is BUILT from the face's own digits and its fraction slash.
  //
  // TWO sizes of it, which is the brief's own distinction. A STANDALONE
  // fraction is a quantity in its own right and reads beside whole numbers,
  // so its digits are set large and its ink spans the same cap height as a
  // `1`. A fraction in a MIXED number is a modifier on the integer beside
  // it, so it is set small, the way ¾ is drawn in a face that has it.
  const VULGAR = { '¼': [1, 4], '½': [1, 2], '¾': [3, 4], '⅓': [1, 3], '⅔': [2, 3],
                   '⅛': [1, 8], '⅜': [3, 8], '⅝': [5, 8], '⅞': [7, 8] };
  // A STANDALONE fraction is set on the line at full size -- 1/2, 3/4, 2/3 --
  // so its numerals are the same type, the same weight and the same baseline
  // as a whole number beside it. A stacked fraction cannot do that: measured,
  // the stacked ½ this card used to draw is pixel-identical to the face's own
  // designed glyph (width 30, ink 26..0 against a digit's 25..0), and its
  // numerals are 27px where a whole number is 38. Set on the line they are 38
  // exactly, which is what makes the quantity column read as one size.
  // Nothing is composed in this form, so it has no missing-glyph hazard at
  // all: ⅓ draws as 1/3 out of digits the subset certainly carries.
  const BAR = '/';

  // A MIXED number keeps its integer full size and sets only the fraction
  // small and RAISED -- 1½, 2¼. That form is still stacked and still built
  // from the face's own digits and U+2044, which is what keeps ⅔ working
  // where the subset has no glyph for it. 0.55 of the row size, lifted by the
  // difference of the two cap heights so its top meets the full cap and its
  // foot stays clear of the baseline: measured, 1½ then inks 25..1 above the
  // baseline, which is a digit's own band.
  const SUP = 0.55;
  const SLASH = '⁄';

  function qtyStyle(size) { return { ...ROW, weight: QTY_WEIGHT, size }; }

  // A quantity is a run of pieces: plain text, and fractions to be built.
  // A fraction is "mixed" when any digit precedes it in the same quantity.
  function qtyPieces(qty) {
    const out = [];
    let plain = '';
    const flush = () => { if (plain) { out.push({ t: 'text', v: plain }); plain = ''; } };
    for (let i = 0; i < qty.length; i++) {
      const ch = qty[i];
      const mixed = /\d/.test(qty.slice(0, i));
      if (VULGAR[ch]) {
        flush();
        out.push({ t: 'frac', n: String(VULGAR[ch][0]), d: String(VULGAR[ch][1]), mixed });
        continue;
      }
      const m = /^(\d+)\/(\d+)/.exec(qty.slice(i));
      if (m && !/\d/.test(qty[i - 1] || '')) {
        flush();
        out.push({ t: 'frac', n: m[1], d: m[2], mixed });
        i += m[0].length - 1;
        continue;
      }
      plain += ch;
    }
    flush();
    return out;
  }

  // The rise is MEASURED, not taken as a fraction of the size: the numerator
  // sits so that its cap reaches the cap of a full-size digit, which is what
  // makes a standalone fraction exactly as tall as the `1` beside it.
  // The superscript's geometry, all of it measured rather than taken as a
  // fraction of the size: `lift` raises the whole little fraction until its
  // cap meets the full digit's, and `rise` is the numerator's own step above
  // the denominator inside it.
  function supParts(size) {
    const st = qtyStyle(size);
    const base = SUP * size;
    const small = 0.72 * base;
    const capFull = core.lineInk('1', st, size).asc;
    const capBase = core.lineInk('1', st, base).asc;
    const capSmall = core.lineInk('1', st, small).asc;
    return { st, base, small, rise: capBase - capSmall, lift: capFull - capBase };
  }

  function fracWidth(piece, size) {
    const st = qtyStyle(size);
    if (!piece.mixed) {
      return M(piece.n, st, size) + M(BAR, st, size) + M(piece.d, st, size);
    }
    const { base, small } = supParts(size);
    return M(piece.n, st, small) + M(SLASH, st, base) + M(piece.d, st, small);
  }

  function qtyWidth(qty, size) {
    if (!qty) return 0;
    const st = qtyStyle(size);
    let w = 0;
    for (const p of qtyPieces(qty)) {
      w += p.t === 'text' ? M(p.v, st, size) : fracWidth(p, size);
    }
    return w;
  }

  function drawQty(qty, x, baseline, size) {
    const st = qtyStyle(size);
    let cx = x;
    for (const p of qtyPieces(qty)) {
      if (p.t === 'text') {
        core.setStyle(st, size);
        ctx.fillText(p.v, cx, baseline);
        cx += M(p.v, st, size);
        continue;
      }
      if (!p.mixed) {
        // on the line, at the row's own size
        for (const part of [p.n, BAR, p.d]) {
          core.setStyle(st, size);
          ctx.fillText(part, cx, baseline);
          cx += M(part, st, size);
        }
        continue;
      }
      const { base, small, rise, lift } = supParts(size);
      core.setStyle(st, small);
      ctx.fillText(p.n, cx, baseline - lift - rise);
      cx += M(p.n, st, small);
      core.setStyle(st, base);
      ctx.fillText(SLASH, cx, baseline - lift);
      cx += M(SLASH, st, base);
      core.setStyle(st, small);
      ctx.fillText(p.d, cx, baseline - lift);
      cx += M(p.d, st, small);
    }
    return cx - x;
  }

  function allRows() {
    const out = [];
    model.sections.forEach((s, si) => s.rows.forEach((r, ri) => out.push({ s: si, r: ri, row: r })));
    return out;
  }

  // One column for the whole card, so every description starts at the same x.
  function qtyColumn(size) {
    let widest = 0;
    for (const { row } of allRows()) widest = Math.max(widest, qtyWidth(row.qty, size));
    widest = Math.max(widest, BULLET_EM * size);
    return Math.max(QTY_MIN_EM * size, widest) + QTY_GUTTER_EM * size;
  }

  /* ---------- layout ---------- */

  // Display type is aligned by its INK, the body by its PEN. At 90px the `I`
  // of "Ingredients" carries a 7px left side bearing, so a pen on the margin
  // indents the title against the list below it; the descriptions keep one
  // pen, because a column of body copy aligned letter by letter would rag,
  // and one pen is what "every description starts at the same x" means.
  function optical(text, st, size) {
    if (!text) return 0;
    core.setStyle(st, size);
    return ctx.measureText(text).actualBoundingBoxLeft;
  }

  // A divider separates two groups the reader can SEE, so one is drawn only
  // where a heading is involved. A recipe with no headings is one continuous
  // list, with no rules and no section gaps.
  function blocksFor(size) {
    const rows = allRows();
    const col = qtyColumn(size);
    const out = [];
    let last = -1;
    for (const item of rows) {
      if (item.s !== last) {
        const grouped = last !== -1
          && (model.sections[last].heading || model.sections[item.s].heading);
        if (grouped) out.push({ type: 'rule' });
        const head = model.sections[item.s].heading;
        if (head) out.push({ type: 'head', text: head });
        last = item.s;
      }
      out.push({ type: 'row', qty: item.row.qty, text: item.row.text, col });
    }
    return out;
  }

  function blockHeight(b, size, width) {
    if (b.type === 'rule') return RULE_ABOVE + RULE_H + RULE_BELOW;
    if (b.type === 'head') {
      const band = core.faceBand(HEADING, HEADING.size);
      return band.asc + band.desc + HEAD_GAP;
    }
    const st = { ...ROW, size };
    const band = core.faceBand(st, size);
    const lines = core.wrap(b.text || ' ', st, size, Math.max(40, width - b.col));
    return band.asc + band.desc + (lines.length - 1) * LEAD * size + ROW_GAP;
  }

  function fillPass(blocks, cols, top, avail, size, width, target) {
    const placed = [];
    let ci = 0, y = top, i = 0;
    while (i < blocks.length && ci < cols) {
      const b = blocks[i];
      if (b.type === 'rule' && y === top) { i++; continue; }
      const h = blockHeight(b, size, width);
      let need = h;
      if (b.type === 'head' && blocks[i + 1]) need += blockHeight(blocks[i + 1], size, width);
      const full = y + need > top + avail;
      const balanced = ci < cols - 1 && y > top && y - top + h / 2 > target;
      if (full || balanced) {
        if (full && y === top) return null;
        ci++; y = top; continue;
      }
      placed.push({ ...b, col: ci, y, h, qtyCol: b.col });
      y += h;
      i++;
    }
    const used = placed.reduce((m, b) => Math.max(m, b.y + b.h - top), 0);
    return { placed, left: blocks.length - i, used, columns: Math.min(ci + 1, cols) };
  }

  // Two columns BALANCE by rendered height. Asking for two and getting one
  // full column beside an empty one is not a two-column card. If balancing
  // leaves anything over, the greedy fill is taken instead.
  function fill(blocks, cols, top, avail, size, width) {
    if (cols < 2) return fillPass(blocks, cols, top, avail, size, width, Infinity);
    let total = 0;
    for (const b of blocks) total += blockHeight(b, size, width);
    const bal = fillPass(blocks, cols, top, avail, size, width, total / cols);
    if (bal && bal.left === 0) return bal;
    const greedy = fillPass(blocks, cols, top, avail, size, width, Infinity);
    if (!greedy) return bal;
    if (!bal) return greedy;
    return greedy.left < bal.left ? greedy : bal;
  }

  // The title at one size: its lines, and the height the block of them
  // reserves. Greedy wrapping, the same pass every other card in this
  // engine uses, so the breaks fall on word boundaries and no character is
  // dropped -- and because it is given the measure, a line can never reach
  // the card's edge.
  function titleFor(size) {
    const lines = core.wrap(model.title || ' ', TITLE, size, MEASURE);
    const band = core.faceBand(TITLE, size);
    return { size, lines,
             block: band.asc + (lines.length - 1) * TITLE_LEAD * size + band.desc + TITLE_GAP };
  }

  function attempt(top, size, t) {
    const width = model.columns === 2 ? (MEASURE - GUTTER) / 2 : MEASURE;
    const listTop = top + t.block;
    const avail = FLOOR - listTop;
    const blocks = blocksFor(size);
    if (!blocks.length) {
      return { top, size, t, listTop, avail, width, placed: [], left: 0, columns: 1, fits: true };
    }
    const f = fill(blocks, model.columns, listTop, avail, size, width);
    if (!f) return null;
    return { top, size, t, listTop, avail, width, placed: f.placed, left: f.left,
             used: f.used, columns: f.columns, fits: f.left === 0 };
  }

  // Three moves, in order, and the spacing never compresses. First the
  // block RISES -- the content uses the vertical space the card already
  // has, by exactly as much as it needs, down to the corner's ceiling.
  // Then the ingredient size steps down, one pixel at a time, and it
  // climbs back the moment the content allows. ONLY THEN does the title
  // take a step down the ladder and the whole sweep runs again.
  //
  // That order is the brief's -- the title's size is preserved wherever it
  // can be -- and it is what leaves the old rule standing for every recipe
  // that was already fitting: the headings never move at all, and the
  // title moves last and only three times.
  function sweep(t) {
    for (let size = ROW.size; size >= ROW_MIN; size--) {
      const high = attempt(TOP_CEIL, size, t);
      if (!high || !high.fits) continue;
      const top = clamp(FLOOR - high.used - t.block, TOP_CEIL, TOP_START);
      const a = attempt(top, size, t);
      return a && a.fits ? a : high;
    }
    return null;
  }

  function layout() {
    let t = null;
    for (const size of TITLE_SIZES) {
      t = titleFor(size);
      const a = sweep(t);
      if (a) return finish(a);
    }
    // Nothing fits even at the floor of both. The smallest title is what
    // gives the overflow the most room before it spills onto a new card.
    const last = attempt(TOP_CEIL, ROW_MIN, t);
    return finish(last || { top: TOP_CEIL, size: ROW_MIN, t, listTop: TOP_CEIL + t.block,
                            avail: 0, width: MEASURE, placed: [], left: allRows().length,
                            columns: 1, fits: false });
  }

  function finish(a) {
    const lines = [];
    const rules = [];
    const st = { ...ROW, size: a.size };
    const band = core.faceBand(st, a.size);
    const hBand = core.faceBand(HEADING, HEADING.size);
    for (const b of a.placed) {
      const x0 = MARGIN_X + b.col * (a.width + GUTTER);
      if (b.type === 'rule') {
        rules.push({ x: x0, y: b.y + RULE_ABOVE, w: a.width, h: RULE_H });
        continue;
      }
      if (b.type === 'head') {
        lines.push({ kind: 'head', text: b.text, size: HEADING.size,
                     x: x0 + optical(b.text, HEADING, HEADING.size),
                     baseline: b.y + hBand.asc });
        continue;
      }
      const wrapped = core.wrap(b.text || ' ', st, a.size, Math.max(40, a.width - b.qtyCol));
      wrapped.forEach((text, i) => {
        lines.push({ kind: i === 0 ? 'row' : 'cont', text, size: a.size,
                     x: x0 + b.qtyCol, baseline: b.y + band.asc + i * LEAD * a.size,
                     qty: i === 0 ? b.qty : '', qtyX: x0, qtyCol: b.qtyCol });
      });
    }
    // One entry per line of the title, each with its OWN optical shift:
    // a line's first glyph has its own side bearing, which is the same
    // correction the section headings already get.
    const title = model.title;
    const tAsc = core.faceBand(TITLE, a.t.size).asc;
    const titleLines = a.t.lines.map((text, i) => ({
      text,
      x: MARGIN_X + optical(text, TITLE, a.t.size),
      baseline: a.top + tAsc + i * TITLE_LEAD * a.t.size,
    }));
    return { ...a, lines, rules, title, titleLines,
             titleX: titleLines[0].x,
             titleBase: titleLines[0].baseline,
             titleSize: a.t.size, head: HEADING.size, row: a.size,
             margin: MARGIN_X, measure: MEASURE, floor: FLOOR, gutter: GUTTER,
             bottom: a.placed.length ? Math.max(...a.placed.map((b) => b.y + b.h)) : a.listTop };
  }

  /* ---------- drawing ---------- */

  function render() {
    const l = layout();
    lastLayout = l;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    core.drawCorner();

    ctx.save();
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    core.setStyle(TITLE, l.titleSize);
    for (const ln of l.titleLines) ctx.fillText(ln.text, ln.x, ln.baseline);

    for (const r of l.rules) ctx.fillRect(r.x, r.y, r.w, r.h);

    for (const ln of l.lines) {
      if (ln.kind === 'head') {
        core.setStyle(HEADING, HEADING.size);
        ctx.fillText(ln.text, ln.x, ln.baseline);
        continue;
      }
      if (ln.kind === 'row') {
        if (ln.qty) {
          drawQty(ln.qty, ln.qtyX, ln.baseline, ln.size);
        } else {
          // Centred on the measured x-height: the disc sits among lowercase
          // letters, so that is the middle the eye reads it against.
          const r = BULLET_EM * ln.size / 2;
          const xh = core.lineInk('x', { ...ROW, size: ln.size }, ln.size).asc;
          ctx.beginPath();
          ctx.arc(ln.qtyX + r, ln.baseline - xh / 2, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      core.setStyle({ ...ROW, size: ln.size }, ln.size);
      ctx.fillText(ln.text, ln.x, ln.baseline);
    }
    ctx.restore();

    reportFit(l);
  }

  /* ---------- the overflow warning ---------- */

  function reportFit(l) {
    if (!sizeNote) return;
    if (l.left > 0) {
      sizeNote.className = 'size-note warn';
      sizeNote.innerHTML = `<span aria-hidden="true">⚠</span> ${l.left} ingredient`
        + `${l.left === 1 ? '' : 's'} will not fit on this card.`;
      sizeNote.title = `Set at the ${ROW_MIN}px floor with the block on the top safe `
        + 'margin; the title and the headings are not shrunk to make room.';
      if (contBtn) contBtn.hidden = false;
    } else {
      sizeNote.className = 'size-note';
      sizeNote.textContent = '';
      sizeNote.removeAttribute('title');
      if (contBtn) contBtn.hidden = true;
    }
  }

  // The rows that will not fit, REMOVED from this card and handed back, so
  // the workspace can put them on a new one. Sections are preserved: a
  // section split across two cards keeps its heading on both.
  function spill() {
    const l = lastLayout;
    if (!l || l.left <= 0) return null;
    const shown = l.placed.filter((b) => b.type === 'row').length;
    const rows = allRows();
    const rest = rows.slice(shown);
    if (!rest.length) return null;
    const out = [];
    for (const item of rest) {
      const heading = model.sections[item.s].heading;
      if (!out.length || out[out.length - 1].key !== item.s) {
        out.push({ key: item.s, heading, rows: [] });
      }
      out[out.length - 1].rows.push({ ...item.row });
    }
    // take them off this card
    for (let i = rows.length - 1; i >= shown; i--) {
      model.sections[rows[i].s].rows.splice(rows[i].r, 1);
    }
    model.sections = model.sections.filter((s) => s.rows.length);
    buildEditor();
    host.render();
    return out.map(({ heading, rows: rs }) => ({ heading, rows: rs }));
  }

  /* ---------- the editor ---------- */

  function smart(t) {
    return window.smartPunctuation ? window.smartPunctuation(t) : t;
  }

  // 1/2 is set as ½ and 1 1/2 as 1½: the same quantity in the glyph the
  // design uses. The measurement itself is never changed.
  const FRACTIONS = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔',
                      '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
  function tidyQty(q) {
    const out = String(q || '').trim().replace(/\s*([-–—])\s*/, '–');
    const mixed = /^(\d+)\s+(\d+\/\d+)$/.exec(out);
    if (mixed && FRACTIONS[mixed[2]]) return mixed[1] + FRACTIONS[mixed[2]];
    if (FRACTIONS[out]) return FRACTIONS[out];
    return out.replace(/\s+/g, ' ');
  }

  function blankSection(heading = '') { return { heading, rows: [{ qty: '', text: '' }] }; }

  /* ---------- reordering: one grip, dragged or arrowed ---------- */

  // A GRIP where there was a pair of arrows. It is a <button>, so it is in
  // the tab order and Up/Down move the item from the keyboard -- the one
  // thing the arrows did that a drag cannot do, kept on the same control
  // rather than as a second set of buttons beside it.
  function grip(label, move) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rx-grip';
    b.title = `${label} — drag, or use the arrow keys`;
    b.setAttribute('aria-label', label);
    b.textContent = '⠿';
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      move(e.key === 'ArrowUp' ? -1 : 1);
    });
    return b;
  }

  // Pointer events rather than HTML5 drag-and-drop: `dragstart` does not
  // fire on touch, and the brief asks for touch where it is practical.
  // It is also the pattern the Carousel Builder already drags its bubbles
  // and its image frames with.
  let drag = null;

  // Where the item would land, as an index into the list WITHOUT it --
  // which is exactly the splice target once it has been taken out. Read
  // off the siblings' midpoints, so the drop follows the pointer rather
  // than the item's own travel.
  function dropIndex(list, y, self) {
    const kids = [...list.children].filter((k) => k !== self && k !== drag.mark);
    let i = 0;
    for (const k of kids) {
      const r = k.getBoundingClientRect();
      if (y > r.top + r.height / 2) i++;
    }
    return { index: i, before: kids[i] || null, last: kids[kids.length - 1] || null };
  }

  // The rule is placed ABSOLUTELY, and that is not decoration. Measured: as
  // an ordinary child it added its own height and the list's 4px gap, so
  // every row below it shifted 8px down the moment it appeared -- which
  // moved the very midpoint the pointer was being judged against, and a
  // drop within 8px of a boundary landed one place short. Out of the flow
  // nothing moves but the rule.
  function markAt(list, before, last) {
    const lr = list.getBoundingClientRect();
    const y = before ? before.getBoundingClientRect().top - lr.top
      : (last ? last.getBoundingClientRect().bottom - lr.top : 0);
    drag.mark.style.top = `${Math.round(y) - 1}px`;
    if (drag.mark.parentNode !== list) list.appendChild(drag.mark);
  }

  function wireDrag(handle, item, list, commit) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      // The grip is the only drag surface, and it takes the gesture away
      // from the fields beside it: no caret is placed, nothing is
      // selected, and on touch the panel does not scroll under the hand.
      e.preventDefault();
      const from = [...list.children].indexOf(item);
      const mark = document.createElement('div');
      mark.className = 'rx-drop';
      drag = { item, list, from, mark, to: from, moved: false };
      item.classList.add('is-dragging');
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag || drag.item !== item) return;
      drag.moved = true;
      const { index, before, last } = dropIndex(list, e.clientY, item);
      drag.to = index;
      markAt(list, before, last);
    });
    const end = () => {
      if (!drag || drag.item !== item) return;
      const { from, to, moved } = drag;
      drag.mark.remove();
      item.classList.remove('is-dragging');
      drag = null;
      if (moved && to !== from) commit(from, to);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  // After a rebuild the DOM is new, so a keyboard move has to put the
  // focus back on the grip it was made from.
  function focusGrip(si, ri) {
    const box = editor.querySelectorAll('.rx-section')[si];
    if (!box) return;
    const g = ri == null ? box.querySelector('.rx-section-head .rx-grip')
                         : box.querySelectorAll('.rx-rows .rx-grip')[ri];
    if (g) g.focus();
  }

  function iconBtn(glyph, label, fn, disabled) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rx-icon';
    b.textContent = glyph;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.disabled = !!disabled;
    b.addEventListener('click', fn);
    return b;
  }

  function buildEditor() {
    if (!editor) return;
    editor.textContent = '';
    model.sections.forEach((sec, si) => {
      const box = document.createElement('div');
      box.className = 'rx-section';

      const head = document.createElement('div');
      head.className = 'rx-section-head';
      const hIn = document.createElement('input');
      hIn.type = 'text';
      hIn.className = 'rx-heading';
      hIn.value = sec.heading;
      hIn.placeholder = 'Section heading (optional)';
      hIn.setAttribute('aria-label', `Section ${si + 1} heading`);
      hIn.addEventListener('input', () => { sec.heading = hIn.value; host.render(); });
      hIn.addEventListener('blur', () => { hIn.value = sec.heading = smart(hIn.value); host.render(); });
      const gs = grip(`Reorder section ${si + 1}`, (dir) => {
        if (moveSection(si, si + dir)) focusGrip(si + dir, null);
      });
      head.appendChild(gs);
      head.appendChild(hIn);
      head.appendChild(iconBtn('✕', 'Delete section', () => {
        model.sections.splice(si, 1);
        if (!model.sections.length) model.sections.push(blankSection());
        buildEditor(); host.render();
      }));
      box.appendChild(head);

      const rows = document.createElement('div');
      rows.className = 'rx-rows';
      sec.rows.forEach((row, ri) => rows.appendChild(rowFields(sec, si, row, ri, rows)));
      box.appendChild(rows);
      // A section is dragged among the sections; its heading, its rows and
      // their order travel with it because it IS the object that moves.
      wireDrag(gs, box, editor, (from, to) => moveSection(from, to));

      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'rx-add';
      add.textContent = '+ Add ingredient';
      add.addEventListener('click', () => {
        sec.rows.push({ qty: '', text: '' });
        buildEditor(); host.render();
        const f = editor.querySelectorAll('.rx-section')[si].querySelectorAll('.rx-text');
        f[f.length - 1].focus();
      });
      box.appendChild(add);
      editor.appendChild(box);
    });
  }

  function rowFields(sec, si, row, ri, list) {
    const line = document.createElement('div');
    line.className = 'rx-row';
    const g = grip(`Reorder ingredient ${ri + 1}`, (dir) => {
      if (moveRow(sec, ri, ri + dir)) focusGrip(si, ri + dir);
    });
    line.appendChild(g);

    const qty = document.createElement('input');
    qty.type = 'text';
    qty.className = 'rx-qty';
    qty.value = row.qty;
    qty.placeholder = 'Qty';
    qty.setAttribute('aria-label', `Quantity, ingredient ${ri + 1}`);
    qty.addEventListener('input', () => { row.qty = qty.value; host.render(); });
    qty.addEventListener('blur', () => { qty.value = row.qty = tidyQty(row.qty); host.render(); });

    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'rx-text';
    text.value = row.text;
    text.placeholder = 'Ingredient';
    text.spellcheck = true;
    text.setAttribute('aria-label', `Ingredient ${ri + 1}`);
    text.addEventListener('input', () => { row.text = text.value; host.render(); });
    text.addEventListener('blur', () => { text.value = row.text = smart(row.text); host.render(); });
    text.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      sec.rows.splice(ri + 1, 0, { qty: '', text: '' });
      buildEditor(); host.render();
      editor.querySelectorAll('.rx-section')[si].querySelectorAll('.rx-text')[ri + 1].focus();
    });

    line.appendChild(qty);
    line.appendChild(text);
    line.appendChild(iconBtn('✕', 'Delete ingredient', () => {
      sec.rows.splice(ri, 1);
      if (!sec.rows.length) sec.rows.push({ qty: '', text: '' });
      buildEditor(); host.render();
    }));
    // An ingredient moves WITHIN its own section, and the quantity cannot
    // be separated from the words: the two are one object in the model and
    // it is the object that moves.
    wireDrag(g, line, list, (from, to) => moveRow(sec, from, to));
    return line;
  }

  // The one place a row is reordered, and the one place a section is, both
  // writing to the MODEL -- so what changed is the recipe rather than the
  // look of the panel, and getState() carries it to the save, the reload
  // and the export without being told.
  function moveRow(sec, from, to) {
    if (to === from || to < 0 || to >= sec.rows.length) return false;
    const [r] = sec.rows.splice(from, 1);
    sec.rows.splice(to, 0, r);
    buildEditor(); host.render();
    return true;
  }

  function moveSection(from, to) {
    if (to === from || to < 0 || to >= model.sections.length) return false;
    const [s] = model.sections.splice(from, 1);
    model.sections.splice(to, 0, s);
    buildEditor(); host.render();
    return true;
  }

  /* ---------- the engine's view of this layout ---------- */

  function getState() {
    return {
      title: model.title,
      columns: model.columns,
      sections: model.sections.map((s) => ({ heading: s.heading,
                                             rows: s.rows.map((r) => ({ ...r })) })),
    };
  }

  function setState(st) {
    const s = st || blank();
    model.title = s.title || 'Ingredients';
    model.columns = s.columns === 2 ? 2 : 1;
    model.sections = (s.sections || []).map((x) => ({ heading: x.heading || '',
                                                      rows: (x.rows || []).map((r) => ({ qty: r.qty || '', text: r.text || '' })) }));
    if (!model.sections.length) model.sections.push(blankSection());
    syncControls();
    buildEditor();
  }

  // The template a new recipe card starts from: the mockup's own recipe, so
  // the card is an example to edit rather than an empty form.
  function blank() {
    return {
      title: 'Ingredients',
      columns: 1,
      sections: [
        { heading: 'Roasted Pumpkin', rows: [
          { qty: '1', text: 'small sugar pumpkin or other large squash' },
          { qty: '', text: 'Olive oil (optional)' },
          { qty: '', text: 'Ground pumpkin pie spice (optional)' },
        ] },
        { heading: 'Pumpkin spice latte syrup', rows: [
          { qty: '1', text: 'cup granulated sugar' },
          { qty: '¾', text: 'cup water, divided' },
          { qty: '½', text: 'cup canned pumpkin (not pumpkin pie filling)' },
          { qty: '½', text: 'teaspoon ground cloves' },
          { qty: '½', text: 'teaspoon ground allspice' },
          { qty: '½', text: 'teaspoon freshly grated or ground nutmeg' },
        ] },
        { heading: 'Garnish', rows: [
          { qty: '', text: 'Whipped cream (optional)' },
          { qty: '', text: 'Caramel sauce, for drizzling (optional)' },
        ] },
      ],
    };
  }

  function signature(st) {
    return JSON.stringify([st.title, st.columns,
      st.sections.map((s) => [s.heading, s.rows.map((r) => [r.qty, r.text])])]);
  }

  /* ---------- controls ---------- */

  let titleInput = null;
  let columnsGroup = null;

  function syncControls() {
    if (titleInput) titleInput.value = model.title;
    if (columnsGroup) {
      [...columnsGroup.querySelectorAll('button')].forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.v) === model.columns);
      });
    }
  }

  function mount(opts) {
    ctx = opts.ctx;
    core = opts.core;
    host = opts;
    editor = document.getElementById('sectionsEditor');
    sizeNote = document.getElementById('sizeNote');
    contBtn = document.getElementById('continueBtn');
    titleInput = document.getElementById('titleInput');
    columnsGroup = document.getElementById('columns');

    if (titleInput) {
      titleInput.addEventListener('input', () => { model.title = titleInput.value; host.render(); });
      titleInput.addEventListener('blur', () => {
        titleInput.value = model.title = smart(model.title);
        host.render();
      });
    }
    if (columnsGroup) {
      columnsGroup.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        model.columns = Number(b.dataset.v);
        syncControls();
        host.render();
      });
    }
    const addSection = document.getElementById('addSection');
    if (addSection) {
      addSection.addEventListener('click', () => {
        model.sections.push(blankSection());
        buildEditor(); host.render();
        const hs = editor.querySelectorAll('.rx-heading');
        hs[hs.length - 1].focus();
      });
    }
    setState(blank());
  }

  return {
    mount, render, layout: () => lastLayout || layout(),
    getState, setState, blank, signature, spill,
    setColumns: (n) => { model.columns = n === 2 ? 2 : 1; syncControls(); host.render(); },
    setRecipe: (sections) => {
      model.sections = sections.map((s) => ({ heading: s.heading || '',
                                              rows: (s.rows || []).map((r) => ({ qty: r.qty || '', text: r.text || '' })) }));
      if (!model.sections.length) model.sections.push(blankSection());
      buildEditor();
      host.render();
    },
    setTitle: (t) => { model.title = t; syncControls(); host.render(); },
    rows: allRows,
    qtyWidth,
    geom: { W, H, MARGIN_X, MEASURE, TOP_DEFAULT, TOP_START, TOP_MIN, TOP_CEIL, FLOOR, GUTTER, RULE_H,
            CREAM, TITLE, TITLE_LEAD, TITLE_SIZES, HEADING, ROW, ROW_MIN, QTY_WEIGHT, QTY_GUTTER_EM,
            QTY_MIN_EM, BULLET_EM, SUP, INK, TRI: window.FoodCore.TRI },
  };
})();
