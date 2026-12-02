/* TODAY Cooking Club — the Recipe (Ingredients) card.
 *
 * The second card type in the Food template. It shares card-core.js with the
 * headline card, so the corner, the measuring and the export are the same
 * code rather than a second copy: there is one corner treatment here, and
 * the headline card's pixels are hashed in tests/food-card.js to prove this
 * file's arrival did not move them.
 *
 * Every number below is measured off the supplied 1200x1500 mockup, which is
 * the canvas's own size and so reads directly in card pixels. What it gives:
 * background (248,241,231); ink (54,58,67), the Charcoal already here; a
 * content edge at 238 on every element; rules 3px from 238 to 969, so the
 * block is centred with ~238 margins; quantities at 238 and descriptions at
 * 276, the wrapped line included. The type scale was not eyeballed but
 * solved -- the ink width of the mockup's own strings against the real face
 * at each size:
 *
 *   title   "Ingredients"               Black 900 at 90   459 / 460
 *   heading "Roasted Pumpkin"           Bold  700 at 52   395 / 396
 *           "Pumpkin spice latte syrup"                   588 / 586
 *           "Garnish"                                     174 / 173
 *   row     "Cup granulated sugar"      Reg   400 at 38   337 / 338
 *           "Whipped cream(optional)"                     401 / 403
 *
 * Three independent headings solving to 52 and three rows to 38 is what
 * makes the scale firm rather than a guess. The title at 90 Black is the
 * headline card's own headline spec, which is why the two read as a set.
 *
 * What the mockup is NOT followed on, because the brief asks for the
 * inconsistencies to be refined rather than copied: its row pitch wanders
 * between 42 and 54 and its rules sit 19/43 and 32/26 from their neighbours,
 * where this card has one rhythm throughout; its longest line overruns its
 * own measure to 995, where this one wraps; and its quantity column is 38px,
 * which its own 3/4 fills completely, where this one is derived from the
 * widest quantity actually on the card.
 */
(() => {
  'use strict';

  const { W, H, SANS, INK, hitsCorner, clamp } = window.FoodCore;

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');

  const core = window.FoodCore.create(ctx);
  const { setStyle, measureLine, faceBand, lineInk, wrap, drawCorner } = core;

  /* ---------- the card's geometry ---------- */

  // The mockup's content edge is 238 on every element and its rules stop at
  // 969, so the block is centred on the card. 240 is that, on the toolbox's
  // own grid, and the measure is what is left.
  const MARGIN_X = 240;
  const MEASURE = W - 2 * MARGIN_X;        // 720
  const TOP_DEFAULT = 300;                 // the mockup's title ink top, 304
  const TOP_TIGHT = 180;                   // as far up as the sweep may pull it
  const FLOOR = 1400;                      // nothing is drawn below this line
  const COL_GUTTER = 48;                   // between the two columns
  const RULE_H = 3;                        // the mockup's own rule

  // --amber-100, the brand's own cream. The mockup measures #F8F1E7, which
  // this matches to within seven levels; the brief asks for an existing
  // brand colour where one fits, and this is it.
  const CREAM = '#fff6ea';
  const BACKGROUNDS = [['Cream', '#fff6ea'], ['Pale blue', '#c9edfa'], ['White', '#ffffff']];

  const TITLE = { family: SANS, weight: 900, size: 90, min: 76, tracking: 0, wordSpace: null };
  const HEADING = { family: SANS, weight: 700, size: 52, min: 44, tracking: 0, wordSpace: null };
  const ROW = { family: SANS, weight: 400, size: 38, min: 30, tracking: 0, wordSpace: null };
  const QTY_WEIGHT = 700;

  // Spacing, as the defaults the sweep starts from. Regularised out of the
  // mockup's own: its wrapped line sits 37 under its first at a 38px size
  // (so a leading of about 1.0 within one ingredient), its ingredients are
  // 42 to 54 apart, and its rules have 19 to 32 above and 26 to 43 below.
  const LEAD = 1.05;                       // within one ingredient
  const ROW_GAP = 8;                       // between ingredients
  const HEAD_GAP = 12;                     // under a section heading
  const TITLE_GAP = 70;                    // under the title
  const RULE_ABOVE = 30;
  const RULE_BELOW = 36;

  // The quantity column is derived, not fixed: the widest quantity actually
  // on the card plus a gutter, floored so a single digit still reads as a
  // column. 0.42em at 38 is 16.
  const QTY_GUTTER_EM = 0.42;
  const QTY_MIN_EM = 1.1;
  const BULLET_EM = 0.3;                   // the disc a no-quantity row gets

  const CONT_SUFFIX = ' (cont.)';

  /* ---------- state ---------- */

  const model = {
    title: 'Ingredients',
    sections: [],
    bg: CREAM,
    titleSize: TITLE.size,
    headSize: HEADING.size,
    rowSize: ROW.size,
    rowGap: ROW_GAP,
    sectionGap: RULE_ABOVE + RULE_BELOW,
    dividers: true,
    bullets: true,
    columns: 1,
    splits: [],            // global row indices: the last row of each card
  };

  let page = 0;            // which card is on screen
  let lastLayout = null;
  let fontsReady = false;

  /* ---------- the model, flattened ---------- */

  // Every ingredient on the card in order, each remembering the section it
  // came from. The split points, the pages and the fitting sweep all count
  // in these global indices, so there is one numbering rather than three.
  function allRows() {
    const out = [];
    model.sections.forEach((s, si) => s.rows.forEach((r, ri) => out.push({ s: si, r: ri, row: r })));
    return out;
  }

  function pageCount() { return model.splits.length + 1; }

  // The half-open range of global rows a card shows.
  function pageRange(p) {
    const rows = allRows();
    const start = p === 0 ? 0 : model.splits[p - 1] + 1;
    const end = p < model.splits.length ? model.splits[p] + 1 : rows.length;
    return [start, Math.max(start, end)];
  }

  function pageTitle(p) {
    return p === 0 ? model.title : model.title + CONT_SUFFIX;
  }

  /* ---------- quantities ---------- */

  // The self-hosted face carries ½ ¼ ¾ but NOT ⅓ ⅔ ⅛ ⅜ ⅝ ⅞ -- measured, by
  // rendering each against a forced fallback. A missing glyph does not fail
  // loudly; it quietly comes from some other font and exports off-brand
  // type, which is the whole reason these faces are self-hosted. The brief
  // names ⅓ and ⅔, so a fraction is BUILT from the face's own digits and its
  // fraction slash (U+2044, which the subset does carry) rather than asked
  // for as a glyph. Every fraction then works, and they all match.
  const VULGAR = { '¼': [1, 4], '½': [1, 2], '¾': [3, 4], '⅓': [1, 3], '⅔': [2, 3],
                   '⅛': [1, 8], '⅜': [3, 8], '⅝': [5, 8], '⅞': [7, 8] };
  const NUM_SCALE = 0.58;        // numerator and denominator, of the row size
  const NUM_RISE = 0.34;         // numerator baseline above the row's
  const SLASH = '⁄';

  // A quantity is a run of pieces: plain text, and fractions to be built.
  function qtyPieces(qty) {
    const out = [];
    let plain = '';
    const flush = () => { if (plain) { out.push({ t: 'text', v: plain }); plain = ''; } };
    for (let i = 0; i < qty.length; i++) {
      const ch = qty[i];
      if (VULGAR[ch]) { flush(); out.push({ t: 'frac', n: String(VULGAR[ch][0]), d: String(VULGAR[ch][1]) }); continue; }
      // a typed a/b, e.g. 1/2 or 2/3, with digits either side
      const m = /^(\d+)\/(\d+)/.exec(qty.slice(i));
      if (m && !/\d/.test(qty[i - 1] || '')) {
        flush(); out.push({ t: 'frac', n: m[1], d: m[2] }); i += m[0].length - 1; continue;
      }
      plain += ch;
    }
    flush();
    return out;
  }

  function qtyStyle(size) { return { ...ROW, weight: QTY_WEIGHT, size }; }

  // Display type is aligned by its INK, not by its pen. At 90px the `I` of
  // "Ingredients" carries a 7px left side bearing, so setting the pen on the
  // margin indents the title visibly against the list below it -- and the
  // mockup has the title, the headings and the quantities all inking at
  // 238-240, i.e. optically flush. The ingredient descriptions are NOT
  // treated this way: they share one pen, which is what makes every
  // description start at the same x, as the brief requires, and a column of
  // body copy aligned letter by letter would rag.
  function optical(text, st, size) {
    if (!text) return 0;
    setStyle(st, size);
    return ctx.measureText(text).actualBoundingBoxLeft;
  }

  function fracWidth(piece, size) {
    const st = qtyStyle(size);
    const small = NUM_SCALE * size;
    return measureLine(piece.n, st, small) + measureLine(SLASH, st, size)
         + measureLine(piece.d, st, small);
  }

  function qtyWidth(qty, size) {
    if (!qty) return 0;
    const st = qtyStyle(size);
    let w = 0;
    for (const p of qtyPieces(qty)) {
      w += p.t === 'text' ? measureLine(p.v, st, size) : fracWidth(p, size);
    }
    return w;
  }

  function drawQty(qty, x, baseline, size) {
    const st = qtyStyle(size);
    const small = NUM_SCALE * size;
    let cx = x;
    for (const p of qtyPieces(qty)) {
      if (p.t === 'text') {
        setStyle(st, size);
        ctx.fillText(p.v, cx, baseline);
        cx += measureLine(p.v, st, size);
      } else {
        setStyle(st, small);
        ctx.fillText(p.n, cx, baseline - NUM_RISE * size);
        cx += measureLine(p.n, st, small);
        setStyle(st, size);
        ctx.fillText(SLASH, cx, baseline);
        cx += measureLine(SLASH, st, size);
        setStyle(st, small);
        ctx.fillText(p.d, cx, baseline);
        cx += measureLine(p.d, st, small);
      }
    }
    return cx - x;
  }

  // One column for the whole card, so every description on every page starts
  // at the same x -- which is what the brief asks for and what the mockup's
  // own 38px column cannot do for its own 3/4.
  function qtyColumn(size) {
    let widest = 0;
    for (const { row } of allRows()) widest = Math.max(widest, qtyWidth(row.qty, size));
    if (model.bullets) widest = Math.max(widest, BULLET_EM * size);
    return Math.max(QTY_MIN_EM * size, widest) + QTY_GUTTER_EM * size;
  }

  /* ---------- layout ---------- */

  // The blocks a card is made of, in order. A row is atomic: it is never
  // split across a column or a card, because half an ingredient is not an
  // ingredient.
  function blocksFor(p, size, headSize) {
    const [from, to] = pageRange(p);
    const rows = allRows().slice(from, to);
    const col = qtyColumn(size);
    const out = [];
    let lastSection = -1;
    for (const item of rows) {
      if (item.s !== lastSection) {
        const grouped = lastSection !== -1
          && (model.sections[lastSection].heading || model.sections[item.s].heading);
        if (grouped && model.dividers) out.push({ type: 'rule' });
        const head = model.sections[item.s].heading;
        if (head) out.push({ type: 'head', text: head, s: item.s });
        lastSection = item.s;
      }
      out.push({ type: 'row', qty: item.row.qty, text: item.row.text, s: item.s, col });
    }
    return out;
  }

  function blockHeight(b, size, headSize, sp, width) {
    if (b.type === 'rule') return sp.ruleAbove + RULE_H + sp.ruleBelow;
    if (b.type === 'head') {
      const band = faceBand({ ...HEADING, size: headSize }, headSize);
      return band.asc + band.desc + sp.headGap;
    }
    const st = { ...ROW, size };
    const band = faceBand(st, size);
    const lines = wrap(b.text || ' ', st, size, Math.max(40, width - b.col));
    const pitch = sp.lead * size;
    return band.asc + band.desc + (lines.length - 1) * pitch + sp.rowGap;
  }

  // Fill the columns in order. A heading that cannot keep at least one of
  // its rows company goes to the next column rather than standing alone at
  // the foot of one, and a rule never opens a column.
  function fillPass(blocks, cols, top, avail, size, headSize, sp, width, target) {
    const placed = [];
    let ci = 0, y = top, i = 0;
    while (i < blocks.length && ci < cols) {
      const b = blocks[i];
      if (b.type === 'rule' && y === top) { i++; continue; }
      const h = blockHeight(b, size, headSize, sp, width);
      let need = h;
      if (b.type === 'head') {
        const next = blocks[i + 1];
        if (next) need += blockHeight(next, size, headSize, sp, width);
      }
      // Past the balance point, or past the floor: on to the next column.
      const full = y + need > top + avail;
      const balanced = ci < cols - 1 && y > top && y - top + h / 2 > target;
      if (full || balanced) {
        if (full && y === top) return null;   // taller than a whole column
        ci++; y = top; continue;
      }
      placed.push({ ...b, col: ci, y, h, qtyCol: b.col });
      y += h;
      i++;
    }
    return { placed, left: blocks.length - i, used: y - top, columns: ci + 1 };
  }

  // One column is a straight fill. Two is BALANCED -- asking for two columns
  // and getting one full one beside an empty one is not a two-column card.
  // The balance can cost capacity when the halves break awkwardly, so if it
  // leaves anything over, the greedy fill is taken instead.
  function fill(blocks, cols, top, avail, size, headSize, sp, width) {
    if (cols < 2) return fillPass(blocks, cols, top, avail, size, headSize, sp, width, Infinity);
    let total = 0;
    for (const b of blocks) total += blockHeight(b, size, headSize, sp, width);
    const bal = fillPass(blocks, cols, top, avail, size, headSize, sp, width, total / cols);
    if (bal && bal.left === 0) return bal;
    const greedy = fillPass(blocks, cols, top, avail, size, headSize, sp, width, Infinity);
    if (!greedy) return bal;
    if (!bal) return greedy;
    return greedy.left < bal.left ? greedy : bal;
  }

  function spacing(d) {
    return {
      lead: 1 + (LEAD - 1) * d,
      rowGap: model.rowGap * d,
      headGap: HEAD_GAP * d,
      titleGap: TITLE_GAP * d,
      ruleAbove: (model.sectionGap * RULE_ABOVE / (RULE_ABOVE + RULE_BELOW)) * d,
      ruleBelow: (model.sectionGap * RULE_BELOW / (RULE_ABOVE + RULE_BELOW)) * d,
    };
  }

  // The ladder the sweep walks, in order, stopping at the first rung that
  // fits. It is a LIST and not a cross product: spacing first, then the top
  // inset, then the ingredient size, then the headings, and the title last
  // of all, so the hierarchy is the last thing to give.
  function ladder() {
    const out = [];
    const dens = [1, 0.8, 0.6];
    const tops = [];
    for (let t = TOP_DEFAULT; t >= TOP_TIGHT; t -= 60) tops.push(t);
    const rows = [];
    for (let s = model.rowSize; s >= ROW.min; s -= 2) rows.push(s);
    const heads = [];
    for (let s = model.headSize; s >= HEADING.min; s -= 4) heads.push(s);
    const titles = [];
    for (let s = model.titleSize; s >= TITLE.min; s -= 4) titles.push(s);

    for (const d of dens) out.push({ d, top: tops[0], row: rows[0], head: heads[0], titleSize: titles[0] });
    const d = dens[dens.length - 1];
    for (const top of tops.slice(1)) out.push({ d, top, row: rows[0], head: heads[0], titleSize: titles[0] });
    const top = tops[tops.length - 1];
    for (const row of rows.slice(1)) out.push({ d, top, row, head: heads[0], titleSize: titles[0] });
    const row = rows[rows.length - 1];
    for (const head of heads.slice(1)) out.push({ d, top, row, head, titleSize: titles[0] });
    const head = heads[heads.length - 1];
    for (const titleSize of titles.slice(1)) out.push({ d, top, row, head, titleSize });
    return out;
  }

  function attempt(p, rung) {
    const sp = spacing(rung.d);
    const titleSt = { ...TITLE, size: rung.titleSize };
    const tBand = faceBand(titleSt, rung.titleSize);
    const listTop = rung.top + tBand.asc + tBand.desc + sp.titleGap;
    const avail = FLOOR - listTop;
    const width = model.columns === 2 ? (MEASURE - COL_GUTTER) / 2 : MEASURE;
    const blocks = blocksFor(p, rung.row, rung.head);
    if (!blocks.length) {
      return { ...rung, sp, titleSt, tBand, listTop, avail, width, placed: [], left: 0,
               columns: 1, fits: true, lines: {} };
    }
    const f = fill(blocks, model.columns, listTop, avail, rung.row, rung.head, sp, width);
    if (!f) return null;
    return { ...rung, sp, titleSt, tBand, listTop, avail, width,
             placed: f.placed, left: f.left, columns: f.columns, fits: f.left === 0 };
  }

  // ONE rung for the whole recipe, not one per card. A set whose first card
  // is set at 30 and whose last is at 38 is not a set, so the sweep finds
  // the rung each card needs and every card is drawn at the deepest of them.
  function chooseRung() {
    const rungs = ladder();
    let worst = -1;
    for (let p = 0; p < pageCount(); p++) {
      for (let i = 0; i < rungs.length; i++) {
        const a = attempt(p, rungs[i]);
        if (a && a.fits) { worst = Math.max(worst, i); break; }
      }
      // A card that fits at NO rung is one the writer still has to continue
      // onto another card. Shrinking the whole set for it would not make it
      // fit, so it is left out of the choice and drawn at the set's size
      // with its warning.
    }
    return { rungs, rung: rungs[worst < 0 ? rungs.length - 1 : worst] };
  }

  function layout(p = page) {
    const { rungs, rung } = chooseRung();
    const chosen = attempt(p, rung);
    if (chosen) return finish(chosen, p);
    // That rung cannot hold this card at all; take the deepest that can.
    let last = null;
    for (const r of rungs) {
      const a = attempt(p, r);
      if (a) last = a;
    }
    if (last) return finish(last, p);
    // Nothing fits at any rung: one ingredient is taller than a column. The
    // card is still drawn, empty, and the warning says how many are missing.
    const floorRung = rungs[rungs.length - 1];
    const sp = spacing(floorRung.d);
    const titleSt = { ...TITLE, size: floorRung.titleSize };
    const tBand = faceBand(titleSt, floorRung.titleSize);
    const [from, to] = pageRange(p);
    return finish({ ...floorRung, sp, titleSt, tBand,
                    listTop: floorRung.top + tBand.asc + tBand.desc + sp.titleGap,
                    avail: 0, width: MEASURE, placed: [], left: to - from,
                    columns: 1, fits: false }, p);
  }

  // Turn the placed blocks into drawable lines: every baseline, the rules,
  // and where the quantity column sits.
  function finish(a, p) {
    const lines = [];
    const rules = [];
    const st = { ...ROW, size: a.row };
    const band = faceBand(st, a.row);
    const hSt = { ...HEADING, size: a.head };
    const hBand = faceBand(hSt, a.head);
    for (const b of a.placed) {
      const x0 = MARGIN_X + b.col * (a.width + COL_GUTTER);
      if (b.type === 'rule') {
        rules.push({ x: x0, y: b.y + a.sp.ruleAbove, w: a.width, h: RULE_H });
        continue;
      }
      if (b.type === 'head') {
        lines.push({ kind: 'head', text: b.text, size: a.head,
                     x: x0 + optical(b.text, hSt, a.head), baseline: b.y + hBand.asc });
        continue;
      }
      const pitch = a.sp.lead * a.row;
      const wrapped = wrap(b.text || ' ', st, a.row, Math.max(40, a.width - b.qtyCol));
      wrapped.forEach((text, i) => {
        lines.push({ kind: i === 0 ? 'row' : 'cont', text,
                     x: x0 + b.qtyCol, baseline: b.y + band.asc + i * pitch, size: a.row,
                     qty: i === 0 ? b.qty : '', qtyX: x0, qtyCol: b.qtyCol });
      });
    }
    const titleX = MARGIN_X + optical(a.title || pageTitle(p), a.titleSt, a.titleSize);
    const titleBase = a.top + a.tBand.asc;
    return { ...a, page: p, lines, rules, titleX, titleBase,
             title: pageTitle(p), measure: MEASURE, margin: MARGIN_X, floor: FLOOR,
             bottom: a.placed.length ? Math.max(...a.placed.map((b) => b.y + b.h)) : a.listTop };
  }

  /* ---------- drawing ---------- */

  function render() {
    const l = layout();
    lastLayout = l;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = model.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    drawCorner();

    ctx.save();
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    setStyle(l.titleSt, l.titleSize);
    ctx.fillText(l.title, l.titleX, l.titleBase);

    for (const r of l.rules) {
      ctx.fillStyle = INK;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }

    for (const ln of l.lines) {
      ctx.fillStyle = INK;
      if (ln.kind === 'head') {
        setStyle({ ...HEADING, size: ln.size }, ln.size);
        ctx.fillText(ln.text, ln.x, ln.baseline);
        continue;
      }
      if (ln.kind === 'row') {
        if (ln.qty) {
          drawQty(ln.qty, ln.qtyX, ln.baseline, ln.size);
        } else if (model.bullets) {
          // Centred on the x-height, measured rather than taken as a
          // fraction of the size: it sits among lowercase letters, so that
          // is the middle the eye reads it against.
          const r = BULLET_EM * ln.size / 2;
          const xh = lineInk('x', { ...ROW, size: ln.size }, ln.size).asc;
          ctx.beginPath();
          ctx.arc(ln.qtyX + r, ln.baseline - xh / 2, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      setStyle({ ...ROW, size: ln.size }, ln.size);
      ctx.fillText(ln.text, ln.x, ln.baseline);
    }
    ctx.restore();

    reportFit(l);
    if (typeof window.__recipeRendered === 'function') window.__recipeRendered();
  }

  /* ---------- the overflow warning and the continuation card ---------- */

  const sizeNote = document.getElementById('sizeNote');
  const contBtn = document.getElementById('continueBtn');

  function reportFit(l) {
    if (l.left > 0) {
      sizeNote.className = 'size-note warn';
      sizeNote.innerHTML = `<span aria-hidden="true">⚠</span> ${l.left} ingredient`
        + `${l.left === 1 ? '' : 's'} will not fit on this card.`;
      sizeNote.title = `Tried spacing down to ${Math.round(l.d * 100)}%, the ingredient size `
        + `down to ${l.row}px and the title down to ${l.titleSize}px.`;
      contBtn.hidden = false;
    } else {
      sizeNote.className = 'size-note';
      sizeNote.textContent = '';
      sizeNote.removeAttribute('title');
      contBtn.hidden = true;
    }
    syncPager();
  }

  // Continue the overflow onto a new card. The split is taken at what fits
  // at the card's OWN sizes and spacing -- the top of the ladder, not the
  // rung the sweep had to climb down to. A continuation card exists so that
  // the type does not have to shrink, so splitting at the squeezed size
  // would hand back fewer cards of smaller type, which is the opposite.
  function continueOnNextCard() {
    const l = lastLayout;
    if (!l || l.left <= 0) return;
    const [from] = pageRange(page);
    const roomy = attempt(page, ladder()[0]);
    const shown = (roomy && roomy.placed.length ? roomy : l)
      .placed.filter((b) => b.type === 'row').length;
    const splitAt = from + shown - 1;
    if (splitAt < from) return;            // nothing fits at all; nothing to split
    model.splits.push(splitAt);
    model.splits.sort((a, b) => a - b);
    render();
  }

  /* ---------- bulk paste ---------- */

  // Leading quantities, longest form first. Each needs whitespace after it,
  // so "1-inch pieces" keeps its measurement in the description and a line
  // opening "(16-ounce)" is never read as a quantity.
  const QTY_PATTERNS = [
    /^(\d+\s+\d+\/\d+)\s+/,                       // 1 1/2
    /^(\d+\s*[¼½¾⅓⅔⅛⅜⅝⅞])\s*/,                    // 1½
    /^([¼½¾⅓⅔⅛⅜⅝⅞])\s*/,                          // ½
    /^(\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)\s+/, // 1-2
    /^(\d+\/\d+)\s+/,                             // 1/2
    /^(\d+(?:\.\d+)?)\s+/,                        // 2 or 0.5
  ];

  // "1/2" and "1 1/2" are set as ½ and 1½: the same quantity in the glyph
  // the design uses. Nothing else about a line is touched -- no unit is
  // converted, no wording changed, nothing dropped.
  const FRACTIONS = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔',
                      '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
  function tidyQty(q) {
    let out = q.trim().replace(/\s*([-–—])\s*/, '–');
    const mixed = /^(\d+)\s+(\d+\/\d+)$/.exec(out);
    if (mixed && FRACTIONS[mixed[2]]) return mixed[1] + FRACTIONS[mixed[2]];
    if (FRACTIONS[out]) return FRACTIONS[out];
    return out.replace(/\s+/g, ' ');
  }

  function looksLikeHeading(line) {
    const t = line.trim();
    if (!t) return false;
    if (/[:：]$/.test(t)) return true;
    if (/^for the\b/i.test(t) && t.length < 60) return true;
    return false;
  }

  function parseList(text) {
    const sections = [];
    let current = null;
    const push = (heading) => { current = { heading, rows: [] }; sections.push(current); };
    let blank = false;
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) { blank = true; continue; }
      if (looksLikeHeading(line)) {
        push(line.replace(/[:：]\s*$/, ''));
        blank = false;
        continue;
      }
      if (!current || (blank && current.rows.length)) {
        if (!current) push('');
        blank = false;
      }
      let qty = '';
      let rest = line;
      for (const re of QTY_PATTERNS) {
        const m = re.exec(line);
        if (m) { qty = tidyQty(m[1]); rest = line.slice(m[0].length).trim(); break; }
      }
      // Nothing is ever dropped: if splitting it would leave no ingredient,
      // the whole line stays as the description for the writer to correct.
      if (!rest) { qty = ''; rest = line; }
      current.rows.push({ qty, text: smart(rest) });
    }
    return sections.filter((s) => s.rows.length || s.heading);
  }

  function smart(t) {
    return window.smartPunctuation ? window.smartPunctuation(t) : t;
  }

  /* ---------- the editor ---------- */

  const editor = document.getElementById('sectionsEditor');

  function blankSection(heading = '') { return { heading, rows: [{ qty: '', text: '' }] }; }

  function buildEditor() {
    editor.innerHTML = '';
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
      hIn.addEventListener('input', () => { sec.heading = hIn.value; render(); });
      hIn.addEventListener('blur', () => { hIn.value = sec.heading = smart(hIn.value); render(); });
      head.appendChild(hIn);
      head.appendChild(iconBtn('↑', 'Move section up', () => moveSection(si, -1), si === 0));
      head.appendChild(iconBtn('↓', 'Move section down', () => moveSection(si, 1),
                               si === model.sections.length - 1));
      head.appendChild(iconBtn('✕', 'Delete section', () => {
        model.sections.splice(si, 1);
        if (!model.sections.length) model.sections.push(blankSection());
        clampSplits(); buildEditor(); render();
      }));
      box.appendChild(head);

      const rows = document.createElement('div');
      rows.className = 'rx-rows';
      sec.rows.forEach((row, ri) => rows.appendChild(rowFields(sec, si, row, ri)));
      box.appendChild(rows);

      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'rx-add';
      add.textContent = '+ Add ingredient';
      add.addEventListener('click', () => {
        sec.rows.push({ qty: '', text: '' });
        buildEditor(); render();
        const last = editor.querySelectorAll('.rx-section')[si].querySelectorAll('.rx-text');
        last[last.length - 1].focus();
      });
      box.appendChild(add);
      editor.appendChild(box);
    });
  }

  function iconBtn(glyph, label, fn, disabled = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rx-icon';
    b.textContent = glyph;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.disabled = disabled;
    b.addEventListener('click', fn);
    return b;
  }

  function rowFields(sec, si, row, ri) {
    const line = document.createElement('div');
    line.className = 'rx-row';

    const qty = document.createElement('input');
    qty.type = 'text';
    qty.className = 'rx-qty';
    qty.value = row.qty;
    qty.placeholder = 'Qty';
    qty.setAttribute('aria-label', `Quantity, ingredient ${ri + 1}`);
    qty.addEventListener('input', () => { row.qty = qty.value; render(); });
    qty.addEventListener('blur', () => { qty.value = row.qty = tidyQty(row.qty); render(); });

    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'rx-text';
    text.value = row.text;
    text.placeholder = 'Ingredient';
    text.spellcheck = true;
    text.setAttribute('aria-label', `Ingredient ${ri + 1}`);
    text.addEventListener('input', () => { row.text = text.value; render(); });
    text.addEventListener('blur', () => { text.value = row.text = smart(row.text); render(); });
    text.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      sec.rows.splice(ri + 1, 0, { qty: '', text: '' });
      buildEditor(); render();
      editor.querySelectorAll('.rx-section')[si].querySelectorAll('.rx-text')[ri + 1].focus();
    });

    line.appendChild(qty);
    line.appendChild(text);
    line.appendChild(iconBtn('↑', 'Move ingredient up', () => moveRow(sec, ri, -1), ri === 0));
    line.appendChild(iconBtn('↓', 'Move ingredient down', () => moveRow(sec, ri, 1),
                             ri === sec.rows.length - 1));
    line.appendChild(iconBtn('✕', 'Delete ingredient', () => {
      sec.rows.splice(ri, 1);
      if (!sec.rows.length) sec.rows.push({ qty: '', text: '' });
      clampSplits(); buildEditor(); render();
    }));
    return line;
  }

  function moveRow(sec, ri, dir) {
    const to = ri + dir;
    if (to < 0 || to >= sec.rows.length) return;
    const [r] = sec.rows.splice(ri, 1);
    sec.rows.splice(to, 0, r);
    buildEditor(); render();
  }

  function moveSection(si, dir) {
    const to = si + dir;
    if (to < 0 || to >= model.sections.length) return;
    const [s] = model.sections.splice(si, 1);
    model.sections.splice(to, 0, s);
    clampSplits(); buildEditor(); render();
  }

  // A split that no longer has rows either side of it is not a card.
  function clampSplits() {
    const n = allRows().length;
    model.splits = model.splits.filter((i) => i >= 0 && i < n - 1);
    page = Math.min(page, pageCount() - 1);
  }

  /* ---------- the pager ---------- */

  const pager = document.getElementById('pager');

  function syncPager() {
    const n = pageCount();
    pager.hidden = n < 2;
    const all = document.getElementById('downloadAll');
    if (all) all.hidden = n < 2;      // nothing to download "all" of, with one
    if (n < 2) return;
    pager.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'control-label';
    label.textContent = 'Card';
    pager.appendChild(label);
    const seg = document.createElement('div');
    seg.className = 'segmented';
    for (let i = 0; i < n; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(i + 1);
      if (i === page) b.className = 'active';
      b.addEventListener('click', () => { page = i; render(); });
      seg.appendChild(b);
    }
    pager.appendChild(seg);
    const drop = document.createElement('button');
    drop.type = 'button';
    drop.className = 'rx-icon';
    drop.textContent = '✕';
    drop.title = 'Merge this card back into the one before it';
    drop.disabled = page === 0;
    drop.addEventListener('click', () => {
      model.splits.splice(page - 1, 1);
      page = Math.max(0, page - 1);
      render();
    });
    pager.appendChild(drop);
  }

  /* ---------- controls ---------- */

  function wireSegmented(group, apply) {
    group.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      [...group.querySelectorAll('button')].forEach((x) => x.classList.toggle('active', x === b));
      apply(b.dataset.v);
    });
  }

  function wireRange(id, outId, set, fmt = (v) => v) {
    const el = document.getElementById(id);
    const out = outId && document.getElementById(outId);
    const run = () => { set(Number(el.value)); if (out) out.textContent = fmt(el.value); render(); };
    el.addEventListener('input', run);
    if (out) out.textContent = fmt(el.value);
  }

  function wireControls() {
    const title = document.getElementById('titleInput');
    title.value = model.title;
    title.addEventListener('input', () => { model.title = title.value; render(); });
    title.addEventListener('blur', () => { title.value = model.title = smart(model.title); render(); });

    const bg = document.getElementById('bgRow');
    BACKGROUNDS.forEach(([name, hex], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rx-swatch' + (i === 0 ? ' active' : '');
      b.style.background = hex;
      b.title = name;
      b.setAttribute('aria-label', name);
      b.addEventListener('click', () => {
        model.bg = hex;
        [...bg.children].forEach((c) => c.classList.toggle('active', c === b));
        render();
      });
      bg.appendChild(b);
    });

    wireRange('titleSize', 'titleSizeOut', (v) => { model.titleSize = v; });
    wireRange('headSize', 'headSizeOut', (v) => { model.headSize = v; });
    wireRange('rowSize', 'rowSizeOut', (v) => { model.rowSize = v; });
    wireRange('rowGap', 'rowGapOut', (v) => { model.rowGap = v; });
    wireRange('sectionGap', 'sectionGapOut', (v) => { model.sectionGap = v; });

    const dividers = document.getElementById('dividerToggle');
    dividers.addEventListener('change', () => { model.dividers = dividers.checked; render(); });
    const bullets = document.getElementById('bulletToggle');
    bullets.addEventListener('change', () => { model.bullets = bullets.checked; render(); });

    wireSegmented(document.getElementById('columns'), (v) => { model.columns = Number(v); render(); });

    document.getElementById('addSection').addEventListener('click', () => {
      model.sections.push(blankSection());
      buildEditor(); render();
      const heads = editor.querySelectorAll('.rx-heading');
      heads[heads.length - 1].focus();
    });

    contBtn.addEventListener('click', continueOnNextCard);

    const paste = document.getElementById('pasteBox');
    const report = document.getElementById('pasteNote');
    document.getElementById('pasteBtn').addEventListener('click', () => {
      const parsed = parseList(paste.value);
      if (!parsed.length) { report.textContent = 'Nothing to read in that.'; return; }
      model.sections = parsed;
      model.splits = [];
      page = 0;
      buildEditor(); render();
      const rows = parsed.reduce((n, s) => n + s.rows.length, 0);
      const heads = parsed.filter((s) => s.heading).length;
      const noQty = parsed.reduce((n, s) => n + s.rows.filter((r) => !r.qty).length, 0);
      report.textContent = `Read ${rows} ingredient${rows === 1 ? '' : 's'}`
        + (heads ? ` in ${heads} section${heads === 1 ? '' : 's'}` : '')
        + (noQty ? `, ${noQty} with no quantity` : '') + '. Check the fields below.';
      paste.value = '';
    });

    document.getElementById('downloadBtn').addEventListener('click', () => {
      const name = document.getElementById('filename').value;
      window.FoodCore.saveJPEG(canvas, name, 'cooking-club-recipe');
    });
    document.getElementById('downloadAll').addEventListener('click', async () => {
      const here = page;
      const name = document.getElementById('filename').value.trim() || 'cooking-club-recipe';
      for (let i = 0; i < pageCount(); i++) {
        page = i;
        render();
        window.FoodCore.saveJPEG(canvas, `${name}-${i + 1}`, `cooking-club-recipe-${i + 1}`);
        await new Promise((r) => setTimeout(r, 250));
      }
      page = here;
      render();
    });
  }

  /* ---------- the suite's window on the card ---------- */

  window.__recipe = {
    layout: () => lastLayout || layout(),
    render,
    model,
    geom: { W, H, MARGIN_X, MEASURE, TOP_DEFAULT, TOP_TIGHT, FLOOR, COL_GUTTER, RULE_H,
            CREAM, TITLE, HEADING, ROW, QTY_WEIGHT, QTY_GUTTER_EM, QTY_MIN_EM, BULLET_EM,
            TRI: window.FoodCore.TRI, INK },
    setTitle: (t) => { model.title = t; document.getElementById('titleInput').value = t; render(); },
    setRecipe: (sections) => {
      model.sections = sections.map((s) => ({ heading: s.heading || '',
                                              rows: s.rows.map((r) => ({ qty: r.qty || '', text: r.text || '' })) }));
      model.splits = [];
      page = 0;
      buildEditor(); render();
    },
    setColumns: (n) => { model.columns = n; render(); },
    setDividers: (on) => { model.dividers = on; render(); },
    setBullets: (on) => { model.bullets = on; render(); },
    setSizes: (o) => { Object.assign(model, o); render(); },
    setPage: (p) => { page = clamp(p, 0, pageCount() - 1); render(); },
    pageCount,
    page: () => page,
    parse: parseList,
    qtyWidth,
    continueOnNextCard,
    splits: () => model.splits.slice(),
    exportURL: () => canvas.toDataURL('image/jpeg', window.FoodCore.EXPORT_Q),
    ready: () => fontsReady && window.FoodCore.logoReady(),
  };

  /* ---------- start ---------- */

  // The card opens on the mockup's own recipe, so the tool is never a blank
  // form: it is an example to edit.
  model.sections = [
    { heading: 'Roasted Pumpkin', rows: [
      { qty: '1', text: 'small sugar pumpkin or other large squash' },
      { qty: '', text: 'Olive oil (optional)' },
      { qty: '', text: 'Ground pumpkin pie spice (optional)' },
    ] },
    { heading: 'Pumpkin spice latte syrup', rows: [
      { qty: '1', text: 'cup granulated sugar' },
      { qty: '¾', text: 'cup water, divided' },
      { qty: '½', text: 'cup canned pumpkin (not pumpkin pie filling) or fresh roasted pumpkin puree' },
      { qty: '½', text: 'teaspoon ground cloves' },
      { qty: '½', text: 'teaspoon ground allspice' },
      { qty: '½', text: 'teaspoon freshly grated or ground nutmeg' },
    ] },
    { heading: 'Garnish', rows: [
      { qty: '', text: 'Whipped cream (optional)' },
      { qty: '', text: 'Caramel sauce, for drizzling (optional)' },
    ] },
  ];

  buildEditor();
  wireControls();
  window.FoodCore.onLogoReady(() => render());
  const scale = () => window.FoodCore.syncScale(canvas, stage);
  window.addEventListener('resize', scale);
  scale();
  render();

  document.fonts.ready.then(() => {
    fontsReady = true;
    render();
    scale();
  });
})();
