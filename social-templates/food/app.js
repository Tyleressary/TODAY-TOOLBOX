/* TODAY Cooking Club — Food headline card.
 *
 * Its own engine on purpose. The Carousel Builder's card carries byte-exact
 * regression hashes and three layouts of its own, so the way to keep this
 * template from moving that one is not to share a file with it. What IS
 * shared is everything already standalone: the self-hosted faces, the smart
 * punctuation converter, the proofreader, and toolbox.css.
 *
 * What is PORTED from social-card/app.js, mechanism and reasoning intact,
 * because it is proven and reinventing it would only find the same bugs
 * again: the capability-probed measuring (CAP / setStyle / measureLine), the
 * greedy wrap that keeps the overlay's caret offsets mapped one-to-one onto
 * the canvas's glyphs, the transparent contenteditable overlay, the photo
 * panel with its pan and zoom, and the JPEG-quality-1 export.
 *
 * Every number in the geometry below was measured off the two supplied
 * 1200x1500 mockups and is named, so the card is a system rather than a
 * picture: see CLAUDE.md for the measurements and what each one came from.
 */
(() => {
  'use strict';

  /* ---------- the canvas ---------- */

  // The canvas, the brand's colours, the corner and the measuring all come
  // from card-core.js, which the Recipe card draws from too: there is one
  // corner treatment in this template, not one per card.
  const { W, H, EXPORT_Q, SANS, CORAL, INK, CAP,
          LOGO_RATIO, TRI, LOGO_W, LOGO_H, LOGO_DIAG_INK, CORNER_CLEAR,
          hitsCorner, clamp } = window.FoodCore;

  const CENTRE_X = W / 2;
  const MAX_ZOOM = 3;
  // The trim either side of a quarter turn. Wide enough for a crooked
  // horizon, narrow enough that the slider is precise at a half degree;
  // a bigger turn is what the buttons are for.
  const FINE_RANGE = 15;

  // The side margin the white boxes sit on, and where the group is anchored
  // vertically. The mockups put the lower-left composition's boxes 45 from
  // the edge; 50 is that, rounded to the toolbox's own grid.
  const SAFE = 50;
  const BOTTOM_INSET = 120;    // Place: Bottom -- group's bottom edge
  const TOP_MIN = 100;         // nothing is laid out above this

  const PAPER = '#ffffff';
  const EMPTY_STAR = '#cccccc';

  // The headline: the brand's non-display face at the mockups' own size.
  // Measured: "Pumpkin Spice Latte Is" inks 906px in the mockup and 908 in
  // Source Sans 3 Black at 90, so 90 is the mockup's size.
  const HEAD = { family: SANS, weight: 900, size: 90, min: 65,
                 tracking: 0, wordSpace: null };

  // The white rectangles, as fractions of the headline size so the whole
  // system scales with it. At 90: 21 across, 6 above and below, 14 between.
  //
  // The vertical one is NOT the mockups' 8, and the box is not their 94. Both
  // were taken from `Hg` -- cap 59, descender 19 -- but real title-case copy
  // inks 67 above the baseline, because the dot on an i or a j rises above
  // the cap and the ascenders reach 64. Measured on the card, every line sat
  // with nothing above it and 8 to 11 below: the ascenders had eaten the top
  // pad and all the slack had fallen to the bottom, which is exactly what the
  // mockups do too (2 above, 7 to 10 below). The box is the FACE's own band
  // plus this padding instead, and the padding is 6 so the box lands at 98.
  const PAD_X_EM = 0.2333;
  const PAD_Y_EM = 0.0667;
  const GAP_EM = 0.1556;       // white gap between one line's box and the next

  // The rating row. The label and the count are the same face at the same
  // size; a star is as tall as that size, which is what the mockups show
  // (stars 49 tall against a 31 cap, i.e. a 47px face).
  const RATE_EM = 0.53;        // of the headline size
  const RATE_GAP_EM = 0.233;   // between the rating's box and the headline's
  const STAR_GAP_F = 0.2;      // of a star's width
  const GROUP_GAP_F = 0.5;     // of the rating size: label | stars | count
  const STAR_STROKE_F = 0.085; // of a star's width

  // The swipe arrow, measured off both mockups: 124 wide at a 90px headline.
  const ARROW_W_EM = 1.378;
  const ARROW_HEAD_W_EM = 0.5;
  const ARROW_HEAD_H_EM = 0.578;
  const ARROW_SHAFT_EM = 0.067;
  const ARROW_GAP_EM = 0.267;  // above it, when it sits below the headline
  const ARROW_SIDE_EM = 0.167; // beside the last line's box

  const PLACEHOLDER = 'Click to add a headline';

  /* ---------- state ---------- */

  // Which LAYOUT is live. The Cooking Club workspace holds Headline and
  // Recipe cards in one carousel, and the same way the Social Card engine
  // carries three layouts, this one carries two: a page holds exactly one
  // live card because the engine binds element ids, so a second card is a
  // second state object, not a second renderer.
  let cardStyle = 'headline';

  const align = { h: 'center', v: 'bottom' };   // bottom | center
  const rating = { show: true, value: 3.5, count: '75', showCount: true };
  const arrow = { show: true, place: 'below' };  // below | beside
  let photo = null;                 // { img, scaleMultiplier, panX, panY }
  let dragState = null;
  let fileDragOver = false;
  let fontsReady = false;
  let lastLayout = null;

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const uploadRow = document.getElementById('uploadRow');
  const sizeNote = document.getElementById('sizeNote');
  const downloadBtn = document.getElementById('downloadBtn');
  const filenameInput = document.getElementById('filename');
  const EDIT = { headline: document.getElementById('edHeadline') };

  // Measuring and drawing, bound to this canvas's context.
  const core = window.FoodCore.create(ctx);
  const { setFont, setStyle, measureLine, faceBand, lineInk, metrics,
          baseSpace, wordAdvance, wordSpacingPx,
          breakOps, sliceLines, breakLongWord, wrap, drawCorner } = core;
  window.FoodCore.onLogoReady(() => render());

  /* ---------- the editable overlay: ported ---------- */

  // The editable's own characters, verbatim. The only transformation is
  // mapping the injected line-break newlines back to the single space each
  // one replaced -- length-preserving, so this is exactly what was typed.
  function blockText(el) {
    return (el.textContent || '').replace(/\n/g, ' ');
  }

  function readEditable(el) {
    return blockText(el).replace(/\s+/g, ' ').trim();
  }

  function smartText(t) {
    return (typeof window.smartPunctuation === 'function') ? window.smartPunctuation(t) : t;
  }

  function locate(el, offset) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let seen = 0, node;
    while ((node = walk.nextNode())) {
      const len = node.textContent.length;
      if (seen + len >= offset) return { node, offset: offset - seen };
      seen += len;
    }
    return node ? { node, offset: node.textContent.length } : null;
  }

  function caretOffset(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0).cloneRange();
    r.selectNodeContents(el);
    r.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return r.toString().length;
  }

  function setCaretOffset(el, offset) {
    const pos = locate(el, Math.max(0, offset));
    if (!pos) return;
    const r = document.createRange();
    r.setStart(pos.node, pos.offset); r.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(r);
  }

  // The canvas chooses the breaks, so the overlay is given them as newlines
  // (.edit-text is pre-wrap). Swapping a space for a newline keeps the text
  // the same length, so the caret offset is unaffected.
  function syncEditableBreaks(el, lines) {
    if (!lines.length) return;
    const wanted = lines.join('\n');
    const cur = el.textContent;
    if (cur === wanted) return;
    if (cur.length !== wanted.length) return;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] === wanted[i]) continue;
      const a = cur[i], b = wanted[i];
      if ((a === ' ' || a === '\n') && (b === ' ' || b === '\n')) continue;
      return;
    }
    const focused = document.activeElement === el;
    const off = focused ? caretOffset(el) : null;
    el.textContent = wanted;
    if (focused && off !== null) setCaretOffset(el, off);
  }

  function setStyles(el, props) {
    for (const k in props) if (el.style[k] !== props[k]) el.style[k] = props[k];
  }

  // The overlay is laid over the TEXT, not over the white boxes: its measure
  // is the box interior, so a left-aligned line starts where the canvas
  // draws it and a centred one shares the card's centre axis.
  function placeEditable(l) {
    const el = EDIT.headline;
    const st = l.st, size = l.size;
    el.classList.toggle('is-blank', !blockText(el).trim());
    syncEditableBreaks(el, l.lines);
    const m = metrics(st, size);
    const lineH = l.pitch;
    const count = Math.max(1, l.lines.length);
    const first = l.boxes.length ? l.boxes[0].textBaseline : H - 200;
    const top = first - m.fontAscent - (lineH - (m.fontAscent + m.fontDescent)) / 2;
    setStyles(el, {
      textAlign: align.h,
      left: `${l.textLeft}px`,
      width: `${l.textW}px`,
      top: `${top}px`,
      height: `${lineH * count}px`,
      fontFamily: st.family,
      fontWeight: String(st.weight),
      fontSize: `${size}px`,
      lineHeight: `${lineH}px`,
      letterSpacing: `${(st.tracking * size).toFixed(3)}px`,
      wordSpacing: `${wordSpacingPx(st, size).toFixed(3)}px`,
      fontKerning: 'normal',
    });
  }

  /* ---------- the photograph: ported ---------- */

  function getPanelRect() {
    return { minX: 0, maxX: W, minY: 0, maxY: H };
  }

  // Rotation is NON-DESTRUCTIVE: the decoded original is never touched and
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

  function buildUploadSlot() {
    uploadRow.innerHTML = '';
    const slot = document.createElement('div');
    slot.className = 'upload-slot' + (photo && photo.img ? ' has-image' : '');

    const label = document.createElement('label');
    label.textContent = 'Image';
    label.htmlFor = 'file-0';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'file-input';
    fileInput.id = 'file-0';
    fileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) loadFile(f);
    });

    const zoomRow = document.createElement('div');
    zoomRow.className = 'zoom-row';
    const zoomLabel = document.createElement('span');
    zoomLabel.textContent = 'Zoom';
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.01';
    zoom.id = 'zoomRange';
    zoom.value = String(photo && photo.img ? photo.scaleMultiplier : 1);
    zoom.disabled = !(photo && photo.img);
    zoom.addEventListener('input', (e) => {
      if (photo) { photo.scaleMultiplier = parseFloat(e.target.value); render(); }
    });

    slot.addEventListener('dragover', (e) => {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      slot.classList.add('drag-over');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault(); slot.classList.remove('drag-over');
      loadFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    // Rotation, in the same panel as the upload and the zoom because it is
    // the same thing: how the photograph sits in the frame. The quarter
    // turns are buttons and the trim is a slider, which is the distinction
    // between "this came off the camera sideways" and "the horizon is off".
    const on = !!(photo && photo.img);

    const rotRow = document.createElement('div');
    rotRow.className = 'zoom-row rotate-row';
    const rotLabel = document.createElement('span');
    rotLabel.textContent = 'Rotate';
    rotRow.appendChild(rotLabel);

    const turn = (dir, glyph, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rot-btn';
      b.innerHTML = glyph;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.disabled = !on;
      b.addEventListener('click', () => {
        if (!photo) return;
        photo.quarter = (((photo.quarter || 0) + dir) % 4 + 4) % 4;
        render();
      });
      return b;
    };
    const arc = (d) => '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
      + `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5"`
      + ' stroke-linecap="round" stroke-linejoin="round"/></svg>';
    rotRow.appendChild(turn(-1, arc('M3.4 8a4.6 4.6 0 1 1 1.35 3.25M3.4 4.6v3.4h3.4'),
                            'Rotate left 90 degrees'));
    rotRow.appendChild(turn(1, arc('M12.6 8a4.6 4.6 0 1 0-1.35 3.25M12.6 4.6v3.4H9.2'),
                            'Rotate right 90 degrees'));

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'rot-reset';
    reset.id = 'rotReset';
    reset.textContent = 'Reset';
    reset.title = 'Put the image back to its original orientation';
    reset.disabled = !on;
    reset.addEventListener('click', () => {
      if (!photo) return;
      photo.quarter = 0;
      photo.fine = 0;
      buildUploadSlot();
      render();
    });
    rotRow.appendChild(reset);

    const fineRow = document.createElement('div');
    fineRow.className = 'zoom-row';
    const fineLabel = document.createElement('span');
    fineLabel.textContent = 'Fine';
    const fine = document.createElement('input');
    fine.type = 'range';
    fine.min = String(-FINE_RANGE);
    fine.max = String(FINE_RANGE);
    fine.step = '0.5';
    fine.id = 'fineRotate';
    fine.value = String(on ? (photo.fine || 0) : 0);
    fine.disabled = !on;
    fine.setAttribute('aria-label', 'Fine rotation, degrees');
    const fineOut = document.createElement('output');
    fineOut.className = 'rot-out';
    fineOut.id = 'fineRotateOut';
    const showFine = () => { fineOut.textContent = `${Number(fine.value).toFixed(1)}\u00b0`; };
    fine.addEventListener('input', () => {
      if (!photo) return;
      photo.fine = parseFloat(fine.value) || 0;
      showFine();
      render();
    });
    showFine();
    fineRow.appendChild(fineLabel); fineRow.appendChild(fine); fineRow.appendChild(fineOut);

    zoomRow.appendChild(zoomLabel); zoomRow.appendChild(zoom);
    slot.appendChild(label); slot.appendChild(fileInput); slot.appendChild(zoomRow);
    slot.appendChild(rotRow); slot.appendChild(fineRow);
    uploadRow.appendChild(slot);
  }

  function loadFile(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      photo = { img, scaleMultiplier: 1, panX: 0, panY: 0, quarter: 0, fine: 0 };
      URL.revokeObjectURL(url);
      buildUploadSlot();
      render();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  /* ---------- the stars ---------- */

  // A real five-pointed star, drawn as a path rather than set as a glyph:
  // a font would render differently wherever the tool is opened and a glyph
  // cannot be half filled without a second font. The inner radius is the
  // regular pentagram's 0.382, so the bounding box is 1.902R x 1.809R.
  const STAR_INNER = 0.382;
  function starPath(cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r * STAR_INNER : r;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // cx, cy are the centre of the star's BOUNDING BOX, so five of them sit on
  // one line however they are filled. The geometric centre is below it: the
  // box runs from -R to 0.809R.
  //
  // A stroked star is drawn on a SMALLER path than a filled one, and by a
  // measured amount rather than half the stroke: a star's point is 36 degrees
  // wide, so a mitred join there runs out to stroke / (2 sin 18deg), which is
  // 1.62 times the stroke and made the outlined stars visibly larger than
  // the filled ones. Insetting by that puts every star's tips on the same
  // radius, which is what "all five identical" has to mean.
  const MITRE = 1 / (2 * Math.sin(Math.PI / 10));
  function drawStar(cx, cy, r, fill) {
    const gy = cy + r * 0.0955;
    const stroke = Math.max(1.5, r * 1.902 * STAR_STROKE_F);
    const inset = r - stroke * MITRE;
    if (fill >= 1) {
      ctx.fillStyle = CORAL;
      starPath(cx, gy, r);
      ctx.fill();
      return;
    }
    ctx.strokeStyle = fill <= 0 ? EMPTY_STAR : CORAL;
    ctx.lineWidth = stroke;
    ctx.lineJoin = 'miter';
    starPath(cx, gy, inset);
    ctx.stroke();
    if (fill <= 0) return;
    // Half: the outline in the brand colour, with the left half filled.
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - r, gy - r, r, r * 2);
    ctx.clip();
    ctx.fillStyle = CORAL;
    starPath(cx, gy, r);
    ctx.fill();
    ctx.restore();
  }

  /* ---------- the arrow ---------- */

  // Shaft and head as ONE path, so the soft shadow the mockups carry is cast
  // by the arrow rather than by each piece over the other.
  function drawArrow(x, cy, size) {
    const w = ARROW_W_EM * size;
    const hw = ARROW_HEAD_W_EM * size;
    const hh = ARROW_HEAD_H_EM * size;
    const sh = ARROW_SHAFT_EM * size;
    ctx.save();
    ctx.fillStyle = PAPER;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = size * 0.13;
    ctx.shadowOffsetY = size * 0.04;
    ctx.beginPath();
    ctx.moveTo(x, cy - sh / 2);
    ctx.lineTo(x + w - hw, cy - sh / 2);
    ctx.lineTo(x + w - hw, cy - hh / 2);
    ctx.lineTo(x + w, cy);
    ctx.lineTo(x + w - hw, cy + hh / 2);
    ctx.lineTo(x + w - hw, cy + sh / 2);
    ctx.lineTo(x, cy + sh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function arrowBox(size) {
    return { w: ARROW_W_EM * size, h: ARROW_HEAD_H_EM * size };
  }

  /* ---------- layout ---------- */

  function rateStyle(size) {
    return { family: SANS, weight: 900, tracking: 0, wordSpace: null, size };
  }

  // The rating row's own measurements, in the order it is drawn.
  function ratingLayout(size, padX, padY) {
    const rs = RATE_EM * size;
    const st = rateStyle(rs);
    const starH = rs;
    const r = starH / 1.809;
    const starW = 1.902 * r;
    const starGap = STAR_GAP_F * starW;
    const groupGap = GROUP_GAP_F * rs;
    const label = 'RATING:';
    const count = `(${rating.count})`;
    const labelW = measureLine(label, st, rs);
    const starsW = 5 * starW + 4 * starGap;
    const countW = rating.showCount ? measureLine(count, st, rs) : 0;
    const contentW = labelW + groupGap + starsW + (rating.showCount ? groupGap + countW : 0);
    // The label and the count share ONE baseline, so the band that is centred
    // is the two of them together: the count's parentheses dip below the
    // baseline where the label's caps do not, and centring them separately
    // would set the two halves of one line at different heights.
    const ink = lineInk(label + (rating.showCount ? count : ''), st, rs);
    const contentH = Math.max(starH, ink.asc + ink.desc);
    return { st, rs, label, count, labelW, starsW, countW, starW, starH, starGap, groupGap, r,
             ink, w: contentW + 2 * padX, h: contentH + 2 * padY, contentH };
  }

  function boxX(w) {
    if (align.h === 'left') return SAFE;
    if (align.h === 'right') return W - SAFE - w;
    return Math.round((W - w) / 2);
  }

  function layout(size) {
    const st = { ...HEAD, size };
    const padX = PAD_X_EM * size;
    const padY = PAD_Y_EM * size;
    const gap = GAP_EM * size;
    // The box is the FACE's band plus the padding, so every line gets a box
    // of the same height whatever letters are in it -- and one tall enough
    // that no ascender, dot or accent is ever pressed against the top edge.
    const band = faceBand(st, size);
    const boxH = band.asc + band.desc + 2 * padY;
    const pitch = boxH + gap;                 // the white gap is exactly `gap`
    const textLeft = SAFE + padX;
    const textW = W - 2 * SAFE - 2 * padX;

    const text = blockText(EDIT.headline);
    let lines = wrap(text, st, size, textW);
    let blank = false;
    if (!lines.length || !text.trim()) {
      // An empty headline still reserves its placeholder, so there is always
      // a white box to click.
      lines = wrap(PLACEHOLDER, st, size, textW);
      blank = true;
    }

    const rate = rating.show ? ratingLayout(size, padX, padY) : null;
    const rateGap = RATE_GAP_EM * size;
    const arrowGap = ARROW_GAP_EM * size;
    const ar = arrow.show ? arrowBox(size) : null;
    const below = !!(ar && arrow.place === 'below');
    const beside = !!(ar && arrow.place === 'beside');

    const groupH = (rate ? rate.h + rateGap : 0)
                 + lines.length * boxH + (lines.length - 1) * gap
                 + (below ? arrowGap + ar.h : 0);
    const top = align.v === 'bottom'
      ? H - BOTTOM_INSET - groupH
      : Math.round((H - groupH) / 2);

    let y = top;
    let rateBox = null;
    if (rate) {
      rateBox = { x: boxX(rate.w), y, w: rate.w, h: rate.h };
      // Where the stars actually land, named here rather than recomputed by
      // anything that wants to know -- the suite reads the canvas at these.
      rate.starsX = rateBox.x + padX + rate.labelW + rate.groupGap;
      rate.starPitch = rate.starW + rate.starGap;
      rate.cy = rateBox.y + rate.h / 2;
      y += rate.h + rateGap;
    }
    const boxes = lines.map((line) => {
      // The box is the measured line plus the padding, so it is the text's
      // own width and follows it when the copy rewraps.
      const w = measureLine(line, st, size) + 2 * padX;
      // And the line's OWN ink is centred in it: an all-caps line inks 62
      // where one with a descender inks 86, so a single baseline cannot sit
      // both of them evenly. The boxes and the gaps between them do not move
      // -- that rhythm is what the eye reads -- only the type inside each.
      const ink = lineInk(blank ? line : line, st, size);
      const b = { line: blank ? '' : line, x: boxX(w), y, w, h: boxH, ink,
                  textX: 0, textBaseline: y + (boxH - (ink.asc + ink.desc)) / 2 + ink.asc };
      b.textX = b.x + padX;
      y += pitch;
      return b;
    });

    let arrowAt = null;
    if (below) {
      // Flush with the WHITE RECTANGLE, not with the text inside it: the
      // composition's outer edge is the box, so left puts the arrow's tail on
      // it, right puts the arrow's tip on it, and centre centres the arrow
      // under the box.
      const last = boxes[boxes.length - 1];
      const ax = align.h === 'left' ? last.x
        : align.h === 'right' ? last.x + last.w - ar.w
          : last.x + (last.w - ar.w) / 2;
      arrowAt = { x: ax, cy: last.y + last.h + arrowGap + ar.h / 2, w: ar.w, h: ar.h };
    } else if (beside) {
      const last = boxes[boxes.length - 1];
      const side = ARROW_SIDE_EM * size;
      const ax = align.h === 'right' ? last.x - side - ar.w : last.x + last.w + side;
      arrowAt = { x: ax, cy: last.y + last.h / 2, w: ar.w, h: ar.h };
    }

    const all = (rateBox ? [rateBox] : []).concat(boxes);
    const widest = Math.max(...all.map((b) => b.w));
    const over = top < TOP_MIN
      || widest > W - 2 * SAFE
      || all.some(hitsCorner)
      || (arrowAt && (arrowAt.x < SAFE || arrowAt.x + arrowAt.w > W - SAFE));

    return { size, st, lines, boxes, rateBox, rate, arrow: arrowAt, blank,
             padX, padY, gap, pitch, boxH, textLeft, textW, top, groupH, over };
  }

  // The largest size at which the whole group fits: the boxes inside the safe
  // margins, clear of the corner, and the group below the top margin. Same
  // rule as the Carousel's headline, with this card's numbers.
  function chooseLayout() {
    let last = null;
    for (let size = HEAD.size; size >= HEAD.min; size--) {
      const l = layout(size);
      if (!l.over) return { ...l, overflow: false };
      last = l;
    }
    return { ...last, overflow: true };
  }

  /* ---------- drawing ---------- */

  function drawTextLine(text, x, baseline, st, size) {
    setStyle(st, size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (CAP.wordSpacing || text.indexOf(' ') < 0) {
      ctx.fillText(text, x, baseline);
      return;
    }
    // Fallback: the gaps are placed by hand, so the words are too.
    const words = text.split(' ');
    const gap = wordAdvance(st, size);
    let cx = x;
    for (const word of words) {
      ctx.fillText(word, cx, baseline);
      cx += ctx.measureText(word).width + gap;
    }
  }

  function drawRating(l) {
    const b = l.rateBox, r = l.rate;
    ctx.fillStyle = PAPER;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    const cy = b.y + b.h / 2;
    let x = b.x + l.padX;
    // The type's own ink is centred on the line the stars are centred on,
    // which is what "vertically aligned" has to mean when one of the three is
    // a shape and the others are type.
    const baseline = cy + (r.ink.asc - r.ink.desc) / 2;
    ctx.fillStyle = INK;
    drawTextLine(r.label, x, baseline, r.st, r.rs);
    x += r.labelW + r.groupGap;
    for (let i = 0; i < 5; i++) {
      const fill = clamp(rating.value - i, 0, 1);
      drawStar(x + r.starW / 2, cy, r.r, fill >= 0.75 ? 1 : fill >= 0.25 ? 0.5 : 0);
      x += r.starW + r.starGap;
    }
    x -= r.starGap;
    if (rating.showCount) {
      x += r.groupGap;
      ctx.fillStyle = INK;
      drawTextLine(r.count, x, baseline, r.st, r.rs);
    }
  }

  function render() {
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    // The overlay belongs to the headline layout: a recipe is entered in
    // the panel, so its card must not carry an invisible text box that
    // outlines itself under the pointer and takes a caret on a click.
    const layer = stage.querySelector('.edit-layer');
    if (layer) layer.hidden = cardStyle === 'recipe';

    if (cardStyle === 'recipe') {
      window.RecipeCard.render();
      syncScale();
      fireRendered();
      return;
    }

    ctx.clearRect(0, 0, W, H);
    if (photo && photo.img) {
      drawPanelImage(photo, getPanelRect());
    } else {
      ctx.fillStyle = '#c9edfa';
      ctx.fillRect(0, 0, W, H);
    }
    if (fileDragOver) {
      ctx.fillStyle = 'rgba(31, 111, 235, 0.18)';
      ctx.fillRect(0, 0, W, H);
    }

    drawCorner();

    if (!fontsReady) return;
    const l = chooseLayout();
    lastLayout = l;

    if (l.rateBox) drawRating(l);

    // The white backgrounds come off the measured line, one per line, so they
    // follow the text's alignment and rewrap with it.
    ctx.fillStyle = PAPER;
    for (const b of l.boxes) ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = INK;
    for (const b of l.boxes) {
      if (b.line) drawTextLine(b.line, b.textX, b.textBaseline, l.st, l.size);
    }

    if (l.arrow) drawArrow(l.arrow.x, l.arrow.cy, l.size);

    syncScale();
    placeEditable(l);
    reportSize(l);
    if (window.proofreadUI) window.proofreadUI.repaintAll();
    fireRendered();
  }

  // One hook for both layouts. The workspace listens on it to refresh a
  // thumbnail and to notice the first edit to a provisional card.
  function fireRendered() {
    if (typeof window.__foodRendered === 'function') window.__foodRendered();
    if (typeof window.__cardRendered === 'function') window.__cardRendered();
  }

  function reportSize(l) {
    if (l.overflow) {
      sizeNote.className = 'size-note is-warning';
      sizeNote.textContent = `Headline is too long — it will not fit inside the margins even at `
        + `${HEAD.min}px, the smallest this card sets. Shorten it, or reduce the review count.`;
    } else {
      sizeNote.className = 'size-note';
      sizeNote.textContent = '';
    }
  }

  const syncScale = () => window.FoodCore.syncScale(canvas, stage);

  /* ---------- editing ---------- */

  const el = EDIT.headline;
  el.addEventListener('focus', () => stage.classList.add('is-editing'));
  el.addEventListener('blur', () => {
    stage.classList.remove('is-editing');
    const tidy = smartText(readEditable(el));
    if (blockText(el).trim() !== '' && el.textContent.replace(/\n/g, ' ') !== tidy) {
      el.textContent = tidy;
    }
    render();
  });
  el.addEventListener('input', () => render());
  el.addEventListener('paste', (e) => {
    e.preventDefault();
    const raw = (e.clipboardData || window.clipboardData).getData('text');
    document.execCommand('insertText', false, smartText(raw.replace(/\s+/g, ' ')));
  });
  // One line of display copy: the canvas chooses the breaks, so a newline
  // typed here would be a break it never chose.
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

  /* ---------- controls ---------- */

  function wireSegmented(group, apply) {
    group.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      apply(b.dataset.v);
      [...group.querySelectorAll('button')].forEach((x) => {
        const on = x === b;
        x.classList.toggle('active', on);
        x.setAttribute('aria-pressed', String(on));
      });
      render();
    });
  }

  wireSegmented(document.getElementById('alignX'), (v) => { align.h = v; });
  wireSegmented(document.getElementById('placeY'), (v) => { align.v = v; });
  wireSegmented(document.getElementById('arrowPlace'), (v) => { arrow.place = v; });

  // Loading another card has to put the segmented buttons where that card
  // left them: the click handler above is the only thing that moved them
  // when there was one card to move.
  function markSegment(id, value) {
    const g = document.getElementById(id);
    if (!g) return;
    [...g.querySelectorAll('button')].forEach((b) => {
      const on = b.dataset.v === value;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function syncAlignBars() {
    markSegment('alignX', align.h);
    markSegment('placeY', align.v);
    markSegment('arrowPlace', arrow.place);
  }

  const ratingRange = document.getElementById('ratingValue');
  const ratingOut = document.getElementById('ratingOut');
  const ratingToggle = document.getElementById('ratingToggle');
  const countInput = document.getElementById('reviewCount');
  const countToggle = document.getElementById('countToggle');
  const arrowToggle = document.getElementById('arrowToggle');

  function syncRatingOut() {
    ratingOut.textContent = rating.value.toFixed(1).replace(/\.0$/, '');
  }

  ratingRange.addEventListener('input', () => {
    rating.value = clamp(parseFloat(ratingRange.value) || 0, 0, 5);
    syncRatingOut();
    render();
  });
  ratingToggle.addEventListener('change', () => {
    rating.show = ratingToggle.checked;
    syncRatingEnabled();
    render();
  });
  countInput.addEventListener('input', () => {
    // Whatever is typed, within reason: the parentheses are the card's.
    rating.count = countInput.value.replace(/[()]/g, '').slice(0, 12);
    render();
  });
  countToggle.addEventListener('change', () => {
    rating.showCount = countToggle.checked;
    render();
  });
  arrowToggle.addEventListener('change', () => {
    arrow.show = arrowToggle.checked;
    syncArrowEnabled();
    render();
  });

  // A control that cannot do anything says so rather than sitting there live.
  function syncRatingEnabled() {
    [ratingRange, countInput, countToggle].forEach((c) => { c.disabled = !rating.show; });
  }
  function syncArrowEnabled() {
    [...document.querySelectorAll('#arrowPlace button')].forEach((b) => {
      b.disabled = !arrow.show;
    });
  }

  /* ---------- the photograph, dragged on the card ---------- */

  function clientToCanvas(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return { x: (clientX - r.left) * (W / r.width), y: (clientY - r.top) * (H / r.height) };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!photo || !photo.img) return;
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    dragState = { startX: x, startY: y, startPanX: photo.panX, startPanY: photo.panY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragState || !photo) return;
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    photo.panX = (dragState.startPanX * W + (x - dragState.startX)) / W;
    photo.panY = (dragState.startPanY * H + (y - dragState.startY)) / H;
    render();
  });
  function endDrag(e) {
    if (dragState && e && e.pointerId !== undefined) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
    dragState = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dragover', (e) => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    if (!fileDragOver) { fileDragOver = true; render(); }
  });
  canvas.addEventListener('dragleave', () => { if (fileDragOver) { fileDragOver = false; render(); } });
  canvas.addEventListener('drop', (e) => {
    e.preventDefault(); fileDragOver = false;
    loadFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    render();
  });

  /* ---------- proofreading ---------- */

  function inkFraction(st, size, pitch) {
    const m = metrics(st, size);
    const half = (pitch - (m.fontAscent + m.fontDescent)) / 2;
    return Math.min(1, (half + m.fontAscent + m.descent * 0.45) / pitch);
  }

  function proofRects(start, end) {
    const a = locate(el, start), b = locate(el, end);
    if (!a || !b || !lastLayout) return [];
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    const f = inkFraction(lastLayout.st, lastLayout.size, lastLayout.pitch);
    return [...r.getClientRects()]
      .filter((q) => q.width > 0)
      .map((q) => ({ x: q.left, y: q.top, w: q.width, h: q.height * f }));
  }

  function proofReplace(start, end, text) {
    const cur = blockText(el);
    el.textContent = cur.slice(0, start) + text + cur.slice(end);
    if (document.activeElement === el) setCaretOffset(el, start + text.length);
    render();
  }

  function wireProofreading() {
    if (!window.proofreadUI || !window.proofreader) return;
    window.proofreadUI.attach({
      name: 'headline', el, register: 'display', hidden: () => false,
      host: stage,
      read: () => blockText(el),
      rects: proofRects,
      replace: proofReplace,
    });
    window.proofreadUI.setNote(document.getElementById('proofNote'));
  }

  /* ---------- export ---------- */

  downloadBtn.addEventListener('click', () => {
    // Nothing leaves this tool with straight punctuation in it.
    const tidy = smartText(readEditable(el));
    if (blockText(el).trim() !== '' && el.textContent.replace(/\n/g, ' ') !== tidy) {
      el.textContent = tidy;
      render();
    }
    window.FoodCore.saveJPEG(canvas, filenameInput.value, 'cooking-club');
  });

  /* ---------- the card as a document ---------- */

  // What a Cooking Club card IS, for the workspace to store and swap. One
  // envelope covers both layouts: the rail never reaches inside it, so a
  // field added to either layout rides along without a change there. The
  // recipe's half comes from its own module, which is the only thing that
  // knows what a recipe holds.
  function getState() {
    return {
      cardStyle,
      headline: blockText(el),
      align: { ...align },
      rating: { ...rating },
      arrow: { ...arrow },
      photo: photo ? { img: photo.img, scaleMultiplier: photo.scaleMultiplier,
                       panX: photo.panX, panY: photo.panY,
                       quarter: photo.quarter || 0, fine: photo.fine || 0 } : null,
      recipe: window.RecipeCard.getState(),
    };
  }

  function setState(st) {
    if (!st) return;
    cardStyle = st.cardStyle === 'recipe' ? 'recipe' : 'headline';
    el.textContent = st.headline || '';
    Object.assign(align, st.align || {});
    Object.assign(rating, st.rating || {});
    Object.assign(arrow, st.arrow || {});
    photo = st.photo ? { ...st.photo } : null;
    window.RecipeCard.setState(st.recipe);
    syncAlignBars();
    ratingRange.value = String(rating.value);
    ratingToggle.checked = rating.show;
    countToggle.checked = rating.showCount;
    countInput.value = rating.count;
    arrowToggle.checked = arrow.show;
    syncRatingOut();
    syncRatingEnabled();
    syncArrowEnabled();
    buildUploadSlot();
    render();
  }

  // The template a new card starts from lives in the ENGINE, built from a
  // snapshot of the start-up document, so the workspace never enumerates
  // the fields it copies -- that list is exactly what goes stale when a
  // field is added.
  let START = null;
  function blankDoc(style) {
    const base = START || getState();
    return { ...JSON.parse(JSON.stringify({ ...base, photo: null })),
             photo: null, cardStyle: style === 'recipe' ? 'recipe' : 'headline',
             recipe: window.RecipeCard.blank() };
  }

  // "The user started working on it", flattened to one comparison.
  function signature(st) {
    return JSON.stringify([
      st.cardStyle, st.headline, st.align, st.rating, st.arrow,
      st.photo ? [st.photo.img ? st.photo.img.src.length : 0,
                  st.photo.img ? st.photo.img.src.slice(-24) : '',
                  st.photo.scaleMultiplier, st.photo.panX, st.photo.panY,
                  st.photo.quarter, st.photo.fine] : null,
      window.RecipeCard.signature(st.recipe),
    ]);
  }

  function setCardStyle(key) {
    cardStyle = key === 'recipe' ? 'recipe' : 'headline';
    render();
  }

  /* ---------- the suite's window on the card ---------- */

  window.__food = {
    getState,
    setState,
    blankDoc,
    signature,
    setCardStyle,
    cardStyle: () => cardStyle,
    recipe: window.RecipeCard,
    layout: () => (cardStyle === 'recipe' ? window.RecipeCard.layout() : chooseLayout()),
    headlineLayout: chooseLayout,
    geom: { W, H, SAFE, BOTTOM_INSET, TOP_MIN, TRI, LOGO_W, LOGO_H, LOGO_DIAG_INK,
            CORNER_CLEAR, PAD_X_EM, PAD_Y_EM, GAP_EM, RATE_EM, HEAD, CORAL, INK, EMPTY_STAR },
    align: () => ({ ...align }),
    setAlign: (h, v) => { if (h) align.h = h; if (v) align.v = v; render(); },
    rating: () => ({ ...rating }),
    setRating: (patch) => {
      Object.assign(rating, patch);
      ratingRange.value = String(rating.value);
      ratingToggle.checked = rating.show;
      countToggle.checked = rating.showCount;
      countInput.value = rating.count;
      syncRatingOut();
      syncRatingEnabled();
      render();
    },
    arrow: () => ({ ...arrow }),
    setArrow: (patch) => {
      Object.assign(arrow, patch);
      arrowToggle.checked = arrow.show;
      syncArrowEnabled();
      render();
    },
    setHeadline: (t) => { el.textContent = t; render(); },
    headline: () => blockText(el),
    rotation: () => (photo ? { quarter: photo.quarter || 0, fine: photo.fine || 0 } : null),
    setRotation: (patch) => {
      if (!photo) return;
      if (patch.quarter !== undefined) photo.quarter = ((patch.quarter % 4) + 4) % 4;
      if (patch.fine !== undefined) photo.fine = clamp(patch.fine, -FINE_RANGE, FINE_RANGE);
      buildUploadSlot();
      render();
    },
    photoMetrics: () => (photo ? panelImageMetrics(photo, getPanelRect()) : null),
    setPhoto: (src) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        photo = { img, scaleMultiplier: 1, panX: 0, panY: 0, quarter: 0, fine: 0 };
        buildUploadSlot(); render(); res();
      };
      img.onerror = rej;
      img.src = src;
    }),
    exportURL: () => canvas.toDataURL('image/jpeg', EXPORT_Q),
    ready: () => fontsReady,
  };

  /* ---------- start ---------- */

  window.RecipeCard.mount({ ctx, core, canvas, render,
                            rendered: () => fireRendered() });

  buildUploadSlot();
  syncRatingOut();
  syncRatingEnabled();
  syncArrowEnabled();
  wireProofreading();

  // The faces have to be in before anything is measured, or the first layout
  // is taken against a fallback and the lines wrap twice.
  const faces = [`900 90px ${SANS}`, `900 48px ${SANS}`];
  Promise.all(faces.map((f) => document.fonts.load(f, 'Hg')))
    .catch(() => {})
    .then(() => { fontsReady = true; render(); });

  window.addEventListener('resize', () => { syncScale(); render(); });
  render();
  START = getState();
})();
