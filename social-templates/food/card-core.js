/* TODAY Cooking Club — the machinery both Food cards are built on.
 *
 * The headline card had all of this to itself until the Recipe card needed
 * the same corner. Rather than draw a second one — which is the one thing
 * the brief forbids, and which would be a second set of numbers to keep in
 * step — the proven parts were lifted out of app.js into here, verbatim,
 * with the reasoning they carry. Nothing was rewritten in the move, and the
 * headline card's rendered pixels are hashed in tests/food-card.js precisely
 * so that this file can be trusted not to have moved them.
 *
 * What lives here is what is true of any card on this canvas: its size, the
 * brand's ink and coral, the capability-probed measuring, the greedy wrap,
 * the corner and the export. What does NOT is anything a particular card
 * composes — boxes, stars, arrows, ingredient rows — which is why this file
 * knows nothing about either layout.
 *
 * Usage: `const core = FoodCore.create(ctx)` binds the measuring and the
 * drawing to one canvas context; the geometry is on FoodCore itself.
 */
window.FoodCore = (() => {
  'use strict';

  const W = 1200;
  const H = 1500;
  const EXPORT_Q = 1;          // 4:4:4 chroma; see CLAUDE.md

  const SANS = "'Source Sans 3 Canvas'";
  const CORAL = '#ff503c';     // the logo asset's own colour, sampled
  const INK = '#363b43';       // Charcoal, already the toolbox's; mock reads 54,58,67
  const PAPER = '#ffffff';     // the headline card's boxes and the cover's tiles

  // The corner. The triangle is a right isosceles one flush to the top and
  // LEFT edges, and it is a FIXED dimension: the size that was approved.
  // The logo's clearance is what gets derived from it, which is the inverse
  // of how this started -- then the logo was fixed at 150 and the triangle
  // followed it:
  //
  //   TRI = LOGO_W + LOGO_H + 2 x MARGIN + CLEAR x sqrt(2)   // 351 at 150
  //
  // The clearance is measured to the ARTWORK, not to its bounding box, and
  // that is what lets the lockup be 20% bigger inside the same corner. The
  // binding corner of the LOGO's box is whichever one faces the diagonal,
  // so moving the triangle from the top-right to the top-left swaps it from
  // the lower-left to the lower-RIGHT. Either one is empty in this lockup --
  // the rainbow, the three centred lines of type and the cutlery all sit
  // away from both -- but not equally, and the number is re-measured rather
  // than assumed: over the asset's inked pixels max(v - ratio x u) reaches
  // 0.6215 toward the lower-left and 0.6354 toward the lower-right, where
  // the bounding box would be 1.0. So in the 45-degree direction the ink
  // reaches only 64% of the way down the box. Placed by the box a 180 logo
  // would have 2.4px of air; placed by its ink it has 20, which is MORE
  // than the 150 one had, and the mirrored corner holds the same 20. The
  // supplied mockups agree: example 1 is a ~347 triangle around a logo
  // whose ink is 180x165, clearing 23, 21 and 14 off the diagonal.
  const LOGO_RATIO = 400 / 362;      // the pre-sized asset's own proportions
  const LOGO_W = 180;
  const LOGO_H = Math.round(LOGO_W / LOGO_RATIO);
  // Measured off assets/food/cooking-club-*.png, which build-logos.py prints
  // so it can be rechecked if the artwork is ever resupplied. Lower means a
  // deader corner and so more room for the lockup. This is the lower-RIGHT
  // reach, the one a top-left triangle binds on; all three lockups read
  // 0.6354 there against 0.6215 toward the lower-left.
  const LOGO_DIAG_INK = 0.6354;
  // One clearance, the same off the top edge, the left edge and the
  // diagonal, so the lockup sits optically centred in the corner. Solve
  //   TRI = LOGO_W + k + LOGO_H x DIAG_INK + k + k x sqrt(2)
  // for k. 20 at 180 wide -- and 20 on either side, because the two reaches
  // differ by too little to move a rounded pixel (19.7 against 20.4), which
  // is why mirroring the corner needed no change to the lockup's size.
  const CORNER_CLEAR = 20;

  // THE LEFT CLEARANCE IS MEASURED FROM WHAT A VIEWER SEES, not from the
  // card's own edge, and that is the whole of the Instagram grid fix. The
  // profile grid draws a 4:5 card at 3:4, which keeps the full height and
  // takes 37.5px off each side; the lockup's ink used to start at 20, so
  // 17.5px of the official mark was cut off in the grid -- measured, on
  // both cards that draw this corner.
  //
  // The triangle still bleeds to the card's physical corner, because it is
  // a bleed graphic and losing a slice of coral costs nothing. Only the
  // LOCKUP moves, and the triangle grows to keep the same air around it.
  const GRID_INSET = window.SafeAreas.visible('ig-grid', W, H).x0;
  const LOGO_X = Math.round(GRID_INSET + CORNER_CLEAR);

  // ONE clearance still, the same off the top edge, off the VISIBLE left
  // edge and off the diagonal, so the lockup sits optically centred in the
  // corner exactly as it did. The equation is the old one with the
  // lockup's x no longer equal to its y:
  //
  //   TRI = LOGO_X + LOGO_W + CLEAR + LOGO_H x DIAG_INK + CLEAR x sqrt(2)
  //
  // 390 at a 180 lockup, against the 351 it was while the left clearance
  // was measured from the card's edge. Measured off the rendered canvas
  // afterwards: 20.5 off the crop line, 20 off the top, 20.1 off the
  // diagonal. Feeding the old numbers back in (LOGO_X = CLEAR = 20) gives
  // 351.9, i.e. the corner this replaces -- the expression is the same one,
  // not a new rule.
  const TRI = Math.round(LOGO_X + LOGO_W + CORNER_CLEAR
                         + LOGO_H * LOGO_DIAG_INK + CORNER_CLEAR * Math.SQRT2);


  // The SWIPE ARROW was here -- a shaft and head as one path, 124 wide at a
  // 90px headline, drawn by the headline card under its copy and by the
  // cover inside its tile. It was removed from all three Cooking Club
  // cards by request; the headline card's recorded hash moved with it.

  /* ---------- the lockup ---------- */

  // Loaded once for the page, whichever card draws it. A card registers a
  // callback rather than assigning onload, so two cards on one page could
  // not knock each other's repaint off.
  const logoImg = new Image();
  logoImg.src = '../../assets/food/cooking-club-white.png?v=1';
  const logoWaiters = [];
  logoImg.onload = () => { for (const fn of logoWaiters) fn(); };
  function onLogoReady(fn) {
    if (logoImg.complete && logoImg.naturalWidth) fn(); else logoWaiters.push(fn);
  }
  const logoReady = () => logoImg.complete && !!logoImg.naturalWidth;

  // Does a box cross the corner's diagonal? A point is inside the triangle
  // when x + y < TRI, and the box's top-LEFT corner is the one that reaches
  // it first. Every card's keep-out reads this one predicate, which is why
  // moving the corner carried the headline card's fitting sweep with it.
  function hitsCorner(b) {
    return b.x + b.y < TRI;
  }

  /* ---------- the editorial break pass ---------- */

  // PORTED from the Carousel Builder, mechanism and comments intact. The two
  // engines deliberately do not share a file -- the Social Card carries
  // byte-exact hashes -- so this is the duplication that buys Food the proven
  // behaviour instead of a second set of the same bugs. The one change the
  // port needed: the Social Card hard-codes its measure as BOX_W, and here it
  // arrives as an argument, because the headline's measure moves with the
  // size sweep.
  //
  // Greedy wrapping -- take as many words as fit -- is what strands widows.
  // This pass is GATED: it does nothing unless the greedy result has a real
  // fault, because an over-eager engine is worse than none. Wholesale
  // rebalancing was measured and rejected: minimising line-length variance
  // turned a clean descending rag (984/861/638) into a zigzag (720/954/810).
  const TYPESET = {
    // A one-word last line this far under the longest line is a widow.
    widowFrac: 0.45,
    // Any last line this far under the longest is an orphan sliver.
    shortFrac: 0.30,
    // A single-word line that is NOT the last one reads as stranded when it
    // is this far under the longest. 0.60 catches "American" (46% of its
    // longest), "Downtown" (57%) and "Determined" (59%) while sparing
    // "Transforming" (66%), a long word filling a fair share of the measure.
    isolatedFrac: 0.60,
    // "Dramatically uneven": no line may fall below this share of the longest.
    evenFloor: 0.45,
    // Enumeration ceiling; hitting it falls back to greedy untouched.
    maxCandidates: 4000,
    // Work ceiling, which is a different thing: maxCandidates counts
    // arrangements that SUCCEED, and on a headline too long to fit almost
    // none do -- the last line overruns the measure, so the path is dropped
    // without ever being counted. The walk is exponential in line count
    // (measured: 1.9M nodes at 9 lines, 11M at 10, 65M at 11, 383M at 12,
    // the last costing 65s for a single keystroke) so the result cap alone
    // never fires and typing freezes the page. Counting nodes bounds the
    // work itself.
    maxNodes: 20000,
  };

  // Words that govern what follows, so a line should not end on one. This is
  // a real editorial convention, not a grammar model: it catches articles,
  // short prepositions, conjunctions and bare numerals, and cannot recognise
  // an arbitrary noun phrase.
  const PHRASE_WORDS = new Set([
    'a', 'an', 'the', 'of', 'to', 'in', 'at', 'on', 'for', 'and', 'or', 'but',
    'as', 'by', 'is', 'it', 'with', 'from', 'that', 'into', 'over', 'per',
  ]);
  function endsPhrase(word) {
    const w = String(word).toLowerCase().replace(/[^a-z0-9’']/g, '');
    return PHRASE_WORDS.has(w) || /^\d+$/.test(w);
  }

  // Single-word lines stranded in the middle of the block. Looking only at
  // the last line let the widow fix trade one fault for another: clearing
  // "Today" produced an isolated "American" at 460px under a 990px line.
  function isolatedCount(lines, widths) {
    const longest = Math.max(...widths);
    if (!longest) return 0;
    let n = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      const n1 = lines[i].trim().split(/\s+/).filter(Boolean).length;
      if (n1 === 1 && widths[i] < longest * TYPESET.isolatedFrac) n++;
    }
    return n;
  }

  // The fault that justifies rewrapping. A line ending on a function word is
  // a blemish ranked on below -- never a trigger, or good rags get destroyed.
  function lineFault(lines, widths) {
    if (lines.length < 2) return null;
    const longest = Math.max(...widths);
    const last = widths[widths.length - 1];
    if (!longest) return null;
    const oneWord = lines[lines.length - 1].trim().split(/\s+/).filter(Boolean).length === 1;
    if (oneWord && last < longest * TYPESET.widowFrac) return 'widow';
    if (last < longest * TYPESET.shortFrac) return 'short-last';
    if (isolatedCount(lines, widths)) return 'isolated';
    return null;
  }


  /* ---------- the page around the canvas ---------- */

  // The overlay is laid out in canvas pixels and scaled to the displayed size.
  function syncScale(canvas, stage) {
    const shown = canvas.getBoundingClientRect().width;
    if (!shown) return;
    const scale = shown / W;
    if (stage.style.getPropertyValue('--card-scale') !== String(scale)) {
      stage.style.setProperty('--card-scale', String(scale));
    }
  }

  // One encoder setting for both cards. Quality 1 is not a round-number
  // flourish: Chrome subsamples colour 4:2:0 at every quality below it and
  // writes 4:4:4 only at 1.
  function saveJPEG(canvas, raw, fallback) {
    const base = (raw || '').trim() || fallback;
    // The trailing hyphen trim is what the prefilled date needs: a writer who
    // types nothing downloads 261216.jpg rather than -261216.jpg.
    const safe = base.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-')
                     .replace(/^-+|-+$/g, '') || fallback;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/jpeg', EXPORT_Q);
    a.download = `${safe}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* ---------- what the browser can do ---------- */

  // What the browser actually does, not what it claims to expose: a property
  // can exist and still not reach measureText or the raster. Probed once, in
  // a scratch context, so the real one is never left in a probe state.
  const CAP = (() => {
    const g = document.createElement('canvas').getContext('2d');
    g.font = '700 100px serif';
    const plain = g.measureText('a b').width;
    let wordSpacing = false, letterSpacing = false, fontKerning = false;
    try { g.wordSpacing = '20px'; wordSpacing = Math.abs(g.measureText('a b').width - plain - 20) < 0.5; }
    catch (e) { /* unsupported */ }
    try { g.wordSpacing = '0px'; } catch (e) { /* noop */ }
    try { g.letterSpacing = '10px'; letterSpacing = Math.abs(g.measureText('a b').width - plain - 30) < 0.5; }
    catch (e) { /* unsupported */ }
    try { g.letterSpacing = '0px'; } catch (e) { /* noop */ }
    try {
      g.fontKerning = 'normal'; const on = g.measureText('AV').width;
      g.fontKerning = 'none'; const off = g.measureText('AV').width;
      g.fontKerning = 'auto'; fontKerning = on !== off;
    } catch (e) { /* unsupported */ }
    return { wordSpacing, letterSpacing, fontKerning };
  })();

  /* ---------- one canvas's worth of the above ---------- */

  // Everything below measures or draws, so it is bound to one context. The
  // capability probe is not: it asks what the BROWSER does, once, in a
  // scratch context, and the answer is the same for every canvas on the page.
  function create(ctx) {
    /* ---------- measuring: ported, including the capability probe ---------- */

    function setFont(family, weight, size) {
      ctx.font = `${weight} ${size}px ${family}`;
    }


    const spaceCache = new Map();
    function baseSpace(family, weight, size) {
      const key = `${weight}|${size}|${family}`;
      let v = spaceCache.get(key);
      if (v !== undefined) return v;
      const hasLS = 'letterSpacing' in ctx, hasWS = 'wordSpacing' in ctx;
      const ls = ctx.letterSpacing, ws = ctx.wordSpacing;
      if (hasLS) ctx.letterSpacing = '0px';
      if (hasWS) ctx.wordSpacing = '0px';
      setFont(family, weight, size);
      v = ctx.measureText(' ').width;
      if (hasLS) ctx.letterSpacing = ls;
      if (hasWS) ctx.wordSpacing = ws;
      spaceCache.set(key, v);
      return v;
    }

    function wordAdvance(st, size) {
      if (st.wordSpace === null || st.wordSpace === undefined) {
        return baseSpace(st.family, st.weight, size);
      }
      return st.wordSpace * size;
    }

    function wordSpacingPx(st, size) {
      return wordAdvance(st, size) - baseSpace(st.family, st.weight, size)
           - (CAP.letterSpacing ? st.tracking * size : 0);
    }

    // Font, tracking, word spacing and kerning together, so a measurement can
    // never be taken under different settings than the drawing.
    function setStyle(st, size) {
      setFont(st.family, st.weight, size);
      if (CAP.fontKerning) ctx.fontKerning = 'normal';
      if (CAP.letterSpacing) ctx.letterSpacing = `${(st.tracking * size).toFixed(3)}px`;
      if (CAP.wordSpacing) ctx.wordSpacing = `${wordSpacingPx(st, size).toFixed(3)}px`;
      else if ('wordSpacing' in ctx) ctx.wordSpacing = '0px';
    }

    function measureLine(text, st, size) {
      setStyle(st, size);
      if (CAP.wordSpacing) return ctx.measureText(text).width;
      const words = text.split(' ');
      if (words.length === 1) return ctx.measureText(text).width;
      let w = 0;
      for (const word of words) w += ctx.measureText(word).width;
      return w + (words.length - 1) * wordAdvance(st, size);
    }

    // The face's ink band: how far its tallest letter rises above the baseline
    // and its deepest falls below, measured rather than assumed. `Hg` is not
    // that band -- it misses the ascenders and the dots, which is what pushed
    // every line against the top of its box. The probe carries a cap, the
    // ascenders, the dotted letters and the descenders; the result is linear in
    // the size (0.744 and 0.211 of it), and cached per size because it is read
    // on every line of every render.
    const BAND_PROBE = 'Hdfklbtgjpqy';
    const bandCache = new Map();
    function faceBand(st, size) {
      const key = `${st.weight}|${size}|${st.family}`;
      let v = bandCache.get(key);
      if (v) return v;
      setStyle(st, size);
      const m = ctx.measureText(BAND_PROBE);
      v = { asc: m.actualBoundingBoxAscent || size * 0.744,
            desc: m.actualBoundingBoxDescent || size * 0.211 };
      bandCache.set(key, v);
      return v;
    }

    // One line's own ink, which is what gets centred in its own box.
    function lineInk(text, st, size) {
      setStyle(st, size);
      const m = ctx.measureText(text || 'H');
      return { asc: m.actualBoundingBoxAscent || size * 0.66,
               desc: m.actualBoundingBoxDescent || size * 0.21 };
    }

    function metrics(st, size) {
      setStyle(st, size);
      const m = ctx.measureText('Hg');
      return {
        ascent: m.actualBoundingBoxAscent || size * 0.66,
        descent: m.actualBoundingBoxDescent || size * 0.21,
        fontAscent: m.fontBoundingBoxAscent || size * 0.8,
        fontDescent: m.fontBoundingBoxDescent || size * 0.2,
      };
    }

    /* ---------- wrapping: ported ---------- */

    // Every index at which a line may break: one whitespace character, which
    // the break consumes. Because exactly one character goes, the lines
    // rejoined with '\n' have the raw text's length and differ from it only at
    // whitespace positions -- which is what keeps the overlay's caret offsets
    // mapped one-to-one onto the canvas's glyphs.
    function breakOps(text) {
      const ops = [];
      for (let i = 0; i < text.length; i++) if (/\s/.test(text[i])) ops.push(i);
      return ops;
    }

    function sliceLines(text, breaks) {
      const lines = [];
      let start = 0;
      for (const b of breaks) { lines.push(text.slice(start, b)); start = b + 1; }
      lines.push(text.slice(start));
      return lines;
    }

    // Only an over-long token is ever split, and only here: ordinary words are
    // measured and drawn whole, so the font's shaping stays intact.
    function breakLongWord(word, maxWidth) {
      const pieces = [];
      let piece = '';
      for (const ch of word) {
        if (piece && ctx.measureText(piece + ch).width > maxWidth) {
          pieces.push(piece);
          piece = ch;
        } else {
          piece += ch;
        }
      }
      if (piece) pieces.push(piece);
      return pieces;
    }

    function wrap(text, st, size, maxWidth) {
      setStyle(st, size);
      if (!text) return [];
      const ops = breakOps(text);
      const breaks = [];
      const M = (a, b) => measureLine(text.slice(a, b), st, size);
      let start = 0;
      let guard = 0;
      while (guard++ < 1000) {
        if (M(start, text.length) <= maxWidth) break;
        let chosen = -1;
        for (let k = 0; k < ops.length; k++) {
          const b = ops[k];
          if (b <= start) continue;
          if (M(start, b) <= maxWidth) chosen = b;
          else break;
        }
        if (chosen < 0) {
          let nextOp = -1;
          for (const b of ops) if (b > start) { nextOp = b; break; }
          const end = nextOp < 0 ? text.length : nextOp;
          setStyle(st, size);
          const pieces = breakLongWord(text.slice(start, end), maxWidth);
          const head = sliceLines(text, breaks).slice(0, -1);
          const rest = nextOp < 0 ? '' : text.slice(nextOp + 1);
          const tail = rest ? wrap(rest, st, size, maxWidth) : [];
          return [...head, ...pieces, ...tail];
        }
        breaks.push(chosen);
        start = chosen + 1;
      }
      return sliceLines(text, breaks);
    }

    /* ---------- balancing, on top of the greedy wrap ---------- */

    // Summed squared shortfall from the longest line: penalises a short line
    // anywhere, not only at the end.
    function raggedness(widths, maxWidth) {
      const longest = Math.max(...widths);
      return widths.reduce((s, w) => s + ((longest - w) / maxWidth) ** 2, 0);
    }

    // Every arrangement with the SAME line count whose lines all fit, pruned
    // on width. Breaks are indices into the raw string, so each candidate's
    // lines rejoin to exactly the user's characters. The line count is fixed,
    // which is what makes the chosen font size, the baselines and every gap
    // impossible to disturb.
    function breakCandidates(text, count, st, size, maxWidth) {
      const ops = breakOps(text);
      if (count - 1 > ops.length) return [];
      const res = [];
      const cache = new Map();
      const width = (a, b) => {
        const key = a + ':' + b;
        let v = cache.get(key);
        if (v === undefined) { v = measureLine(text.slice(a, b), st, size); cache.set(key, v); }
        return v;
      };
      let capped = false;
      let budget = TYPESET.maxNodes;
      const walk = (start, left, acc, from) => {
        if (capped) return;
        if (--budget < 0 || res.length >= TYPESET.maxCandidates) { capped = true; return; }
        if (left === 1) {
          if (start < text.length && width(start, text.length) <= maxWidth) res.push([...acc]);
          return;
        }
        for (let k = from; k < ops.length; k++) {
          const b = ops[k];
          if (b <= start) continue;
          if (width(start, b) > maxWidth) break;   // longer prefixes only get wider
          walk(b + 1, left - 1, [...acc, b], k + 1);
        }
      };
      walk(0, count, [], 0);
      if (capped) return null;
      return res
        .map((breaks) => {
          const lines = sliceLines(text, breaks);
          return { lines, widths: lines.map((l) => measureLine(l, st, size)) };
        })
        // A break either side of a whitespace run would leave a blank line.
        .filter((c) => c.lines.every((l) => l.trim().length));
    }

    function polishLines(text, lines, st, size, maxWidth) {
      if (lines.length < 2) return lines;
      const widths = lines.map((t) => measureLine(t, st, size));
      if (!lineFault(lines, widths)) return lines;          // already fine

      const cands = breakCandidates(text, lines.length, st, size, maxWidth);
      if (!cands || !cands.length) return lines;            // hit the cap, or none

      const clean = cands.filter((c) => !lineFault(c.lines, c.widths));
      if (!clean.length) return lines;                      // no cure; leave it

      // Never trade a widow for dramatic unevenness.
      const evenness = (c) => Math.min(...c.widths) / Math.max(...c.widths);
      let pool = clean.filter((c) => evenness(c) >= TYPESET.evenFloor);
      if (!pool.length) pool = clean;

      // Isolated interior lines first, then phrase grouping, then rag.
      let best = null, bestKey = null;
      for (const c of pool) {
        const phrase = c.lines.slice(0, -1)
          .filter((l) => endsPhrase(l.trim().split(/\s+/).pop())).length;
        const key = [isolatedCount(c.lines, c.widths), phrase, raggedness(c.widths, maxWidth)];
        const better = !bestKey
          || key[0] < bestKey[0]
          || (key[0] === bestKey[0] && key[1] < bestKey[1])
          || (key[0] === bestKey[0] && key[1] === bestKey[1] && key[2] < bestKey[2]);
        if (better) { best = c; bestKey = key; }
      }
      return best ? best.lines : lines;
    }

    // What every layout should call instead of wrap(). A newline in the text
    // is a HARD break -- the writer pressed Enter -- and is never moved: the
    // segments either side are wrapped and balanced on their own, so the
    // writer's break survives and the rest of the copy is still set properly.
    //
    // Splitting first is also what keeps a hard break out of breakOps(), whose
    // /\s/ matches a newline and would otherwise treat it as an ordinary
    // opportunity to break -- which is exactly the bug that made Enter
    // unusable on this card.
    //
    // Rejoining the returned lines with newlines gives back a string of the
    // same LENGTH as `text`, because both the split and sliceLines() consume
    // the one character they break on. That is the invariant the editing
    // overlay's caret offsets depend on.
    function wrapBalanced(text, st, size, maxWidth) {
      const segs = String(text == null ? '' : text).split('\n');
      const out = [];
      for (const seg of segs) {
        const greedy = wrap(seg, st, size, maxWidth);
        // An empty segment still contributes its line, or the rejoin would be
        // shorter than the text and the overlay would fall out of step.
        if (!greedy.length) { out.push(''); continue; }
        out.push(...polishLines(seg, greedy, st, size, maxWidth));
      }
      return out;
    }

    /* ---------- the corner ---------- */

    // A right isosceles triangle flush to the top and left edges, with the
    // lockup inside it. Nothing here is positioned by hand: the logo's box
    // comes off the two edges and the triangle's size comes off the logo.
    // This is the ONE place the corner is drawn, so it is the one place that
    // decides the lockup's distance from the top and from the left -- the
    // same CORNER_CLEAR on both, on every card that draws a corner.
    function drawCorner() {
      ctx.save();
      ctx.fillStyle = CORAL;
      ctx.beginPath();
      ctx.moveTo(TRI, 0);
      ctx.lineTo(0, 0);
      ctx.lineTo(0, TRI);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawLogo(LOGO_X, CORNER_CLEAR);
    }

    // The lockup at its established size, wherever a card wants it. One
    // function, so "the same size as the other Cooking Club cards" is a fact
    // rather than a number copied into a second place.
    function drawLogo(x, y) {
      if (!logoImg.complete || !logoImg.naturalWidth) return false;
      ctx.drawImage(logoImg, x, y, LOGO_W, LOGO_H);
      return true;
    }

    // never re-encoded. It is two numbers on the panel -- whole quarter turns
    // from the buttons and a small trim from the slider -- and everything else
    // is arithmetic at draw time, so it costs nothing to undo.
    function photoAngle(panel) {
      return ((panel.quarter || 0) * 90 + (panel.fine || 0)) * Math.PI / 180;
    }

    // Cover, pan limits and the draw, all in one place, because they have to
    // agree: the whole point is that no corner of the card is ever empty.
    //
    // A rotated image covers the card when the UNROTATED image covers the
    // card turned the other way, so the card is measured along the image's own
    // axes -- bboxW|cos| + bboxH|sin| across, and the mirror of that down --
    // and the cover scale is taken from that instead of from the card. At 45
    // degrees on this 4:5 canvas that is about 1.44x the upright scale, which
    // is the zoom rotation costs; the slider's own zoom multiplies it.
    //
    // The pan is clamped along those same axes and then turned back, rather
    // than clamped in the card's: the rotated image does not fill its own
    // bounding box, so a limit measured in card axes would let a corner off
    // the edge of the photograph.
    //
    // At zero rotation every expression below evaluates to the one it
    // replaced -- cos 0 and sin 0 are exact -- so an upright card is the same
    // card to the pixel, which the suite's hash checks.
    function panelImageMetrics(panel, bbox) {
      const bboxW = bbox.maxX - bbox.minX;
      const bboxH = bbox.maxY - bbox.minY;
      const angle = photoAngle(panel);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const c = Math.abs(cosA);
      const s = Math.abs(sinA);
      const reqW = bboxW * c + bboxH * s;
      const reqH = bboxW * s + bboxH * c;
      const baseScale = Math.max(reqW / panel.img.width, reqH / panel.img.height);
      const effScale = baseScale * panel.scaleMultiplier;
      const drawW = panel.img.width * effScale;
      const drawH = panel.img.height * effScale;
      const halfExtraW = Math.max(0, (drawW - reqW) / 2);
      const halfExtraH = Math.max(0, (drawH - reqH) / 2);
      const dx = panel.panX * bboxW;
      const dy = panel.panY * bboxH;
      const u = clamp(-(dx * cosA + dy * sinA), -halfExtraW, halfExtraW);
      const v = clamp(dx * sinA - dy * cosA, -halfExtraH, halfExtraH);
      const panXpx = -(u * cosA - v * sinA);
      const panYpx = -(u * sinA + v * cosA);
      return { drawW, drawH, panXpx, panYpx, angle };
    }

    function drawPanelImage(panel, bbox) {
      const { drawW, drawH, panXpx, panYpx, angle } = panelImageMetrics(panel, bbox);
      const cx = bbox.minX + (bbox.maxX - bbox.minX) / 2 + panXpx;
      const cy = bbox.minY + (bbox.maxY - bbox.minY) / 2 + panYpx;
      if (!angle) {
        // the upright path, untransformed, exactly as it always was
        ctx.drawImage(panel.img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        return;
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.drawImage(panel.img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    return { setFont, setStyle, measureLine, faceBand, lineInk, metrics,
             baseSpace, wordAdvance, wordSpacingPx,
             breakOps, sliceLines, breakLongWord, wrap, wrapBalanced,
             polishLines, drawCorner,
             photoAngle, panelImageMetrics, drawPanelImage,
             drawLogo };
  }

  return { W, H, EXPORT_Q, SANS, CORAL, INK, CAP, PAPER,
           LOGO_RATIO, TRI, LOGO_W, LOGO_H, LOGO_DIAG_INK, CORNER_CLEAR, LOGO_X,
           TYPESET, endsPhrase, lineFault, isolatedCount,
           create, onLogoReady, logoReady, hitsCorner, syncScale, saveJPEG, clamp };
})();
