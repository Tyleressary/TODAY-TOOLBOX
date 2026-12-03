/* TODAY Cooking Club — the Cover layout.
 *
 * A third layout of the Cooking Club engine: app.js owns the canvas, the
 * card's state envelope and the render dispatch, and calls in here when the
 * live card is a cover. The photo panel, the arrow and the lockup are
 * card-core.js, the same code the headline card draws with.
 *
 * THE GRID IS CALCULATED, NOT PLACED. One margin and one gutter, and every
 * edge in the composition comes out of them, so nothing can drift and no
 * rounding can accumulate between rows:
 *
 *   MARGIN = GUTTER = 30      the outer inset is one gutter, so the whole
 *                             composition reads as a single grid
 *   COL = (1200 - 2x30 - 2x30) / 3 = 360
 *   ROW = (1500 - 2x30 - 2x30) / 3 = 460
 *
 *   across:  30 + 360 + 30 + 360 + 30 + 360 + 30 = 1200
 *   down:    30 + 460 + 30 + 460 + 30 + 460 + 30 = 1500
 *
 * Every one of the seven photo tiles is 360x460. The headline tile is two
 * columns and the gutter between them -- 360 + 30 + 360 = 750 -- by one row,
 * 460, so it is exactly twice a tile's width plus the gutter and exactly a
 * tile's height. All four numbers are integers, which is the point: the
 * tiles are generated from COL and ROW rather than positioned one by one.
 *
 * The supplied mockup is a rough one and is NOT followed on its geometry: it
 * has no outer margin at all (its tiles run off the canvas and are clipped),
 * its rows are three different heights, its headline tile is wider than two
 * columns, and its logo touches the headline under it. What is taken from it
 * is the composition -- seven photographs around a coral tile in the middle
 * left -- the empty-tile grey it uses (189,189,189) and its stacking order
 * inside the tile: lockup, headline, date, arrow.
 */
window.CoverCard = (() => {
  'use strict';

  const { W, H, SANS, CORAL, PAPER, LOGO_W, LOGO_H, clamp } = window.FoodCore;

  /* ---------- the grid ---------- */

  const MARGIN = 30;
  const GUTTER = 30;
  const COL = (W - 2 * MARGIN - 2 * GUTTER) / 3;     // 360
  const ROW = (H - 2 * MARGIN - 2 * GUTTER) / 3;     // 460
  const HEAD_W = 2 * COL + GUTTER;                   // 750
  const TILE_BG = '#bdbdbd';                         // the mockup's own grey

  const colX = (i) => MARGIN + i * (COL + GUTTER);
  const rowY = (r) => MARGIN + r * (ROW + GUTTER);

  // Top row 1-2-3, the headline tile beside photo 4, bottom row 5-6-7.
  const SLOTS = [[0, 0], [1, 0], [2, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
  const PHOTO_COUNT = SLOTS.length;

  function tiles() {
    return SLOTS.map(([c, r]) => ({ x: colX(c), y: rowY(r), w: COL, h: ROW }));
  }

  function headTile() {
    return { x: colX(0), y: rowY(1), w: HEAD_W, h: ROW };
  }

  /* ---------- the headline tile's own type ---------- */

  const HEAD = { family: SANS, weight: 900, size: 90, min: 65, tracking: 0, wordSpace: null };
  const DATE = { family: SANS, weight: 600, size: 34, tracking: 0, wordSpace: null };
  // Display type at this size wants tight leading, and the mockup sets its
  // own two lines tighter again (0.89). 0.95 is the compromise: it reads as
  // one block rather than two sentences, and it buys the headline a couple
  // of points of size.
  const LEAD = 0.95;
  const PAD_X = 36;
  const PAD_Y = 18;
  const GAP_LOGO = 22;              // under the lockup
  const GAP_DATE = 16;              // under the headline
  const GAP_ARROW = 16;             // under the date
  const ARROW_SIZE = 56;            // ~77 wide, 32 tall, by card-core's proportions

  /* ---------- mounted state ---------- */

  let ctx = null;
  let core = null;
  let host = null;
  let editor = null;
  let sizeNote = null;

  const model = {
    headline: 'What To Cook Next Week',
    date: 'December 6–13',
    arrow: true,
    photos: new Array(PHOTO_COUNT).fill(null),
  };
  let lastLayout = null;
  let drag = null;
  // Which tile a dragged file is hovering, -1 for none. A cover shows
  // this per TILE rather than over the whole canvas, because the
  // photograph about to land is one of seven and the only useful thing
  // the feedback can say is which.
  let dropTarget = -1;

  /* ---------- layout ---------- */

  // A cover headline is BALANCED, not greedy. Greedy wrapping puts "What To
  // Cook Next" on one line and "Week" alone underneath, which is the widow
  // the rough mockup itself avoids. The lines are instead chosen to even
  // out: over the same number of lines greedy would use, the breaks that
  // minimise the sum of the squared slack. A headline is a handful of
  // words, so the exact answer is cheap -- there is no reason to guess at
  // it. The card's other layouts keep greedy wrapping, because their copy
  // is typed on a caret-mapped overlay and this is not.
  function balanced(text, st, size, maxW) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const greedy = core.wrap(text, st, size, maxW);
    const k = greedy.length;
    if (k < 2 || words.length < 2) return greedy;
    const n = words.length;
    const wide = [];
    for (let i = 0; i < n; i++) {
      wide.push([]);
      for (let j = i; j < n; j++) {
        wide[i][j] = core.measureLine(words.slice(i, j + 1).join(' '), st, size);
      }
    }
    const best = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(Infinity));
    const cut = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(-1));
    best[0][n] = 0;
    for (let l = 1; l <= k; l++) {
      for (let i = n - 1; i >= 0; i--) {
        for (let j = i; j < n; j++) {
          if (wide[i][j] > maxW && j > i) break;
          const rest = best[l - 1][j + 1];
          if (rest === Infinity) continue;
          const slack = maxW - wide[i][j];
          const cost = rest + slack * slack;
          if (cost < best[l][i]) { best[l][i] = cost; cut[l][i] = j; }
        }
      }
    }
    if (best[k][0] === Infinity) return greedy;
    const out = [];
    let i = 0;
    for (let l = k; l >= 1; l--) {
      const j = cut[l][i];
      out.push(words.slice(i, j + 1).join(' '));
      i = j + 1;
    }
    return out;
  }

  function blockFor(size, inner) {
    const st = { ...HEAD, size };
    const lines = balanced(model.headline || ' ', st, size, inner);
    const band = core.faceBand(st, size);
    return { lines, h: band.asc + band.desc + (lines.length - 1) * LEAD * size, band };
  }

  function layout() {
    const tile = headTile();
    const inner = tile.w - 2 * PAD_X;
    const dateBand = core.faceBand(DATE, DATE.size);
    const dateH = model.date ? dateBand.asc + dateBand.desc : 0;
    const arrow = model.arrow ? core.arrowBox(ARROW_SIZE) : null;

    // Everything in the tile that is not the headline, so what is left is
    // what the headline has to fit into.
    const fixed = 2 * PAD_Y + LOGO_H + GAP_LOGO
                + (model.date ? GAP_DATE + dateH : 0)
                + (arrow ? GAP_ARROW + arrow.h : 0);
    const room = tile.h - fixed;

    let size = HEAD.size;
    let block = blockFor(size, inner);
    while (block.h > room && size > HEAD.min) {
      size -= 1;
      block = blockFor(size, inner);
    }
    const overflow = block.h > room;

    // The stack is centred in whatever the tile has left over, so a short
    // headline sits in the middle of the tile rather than against its top.
    const stackH = LOGO_H + GAP_LOGO + Math.min(block.h, room)
                 + (model.date ? GAP_DATE + dateH : 0)
                 + (arrow ? GAP_ARROW + arrow.h : 0);
    let y = tile.y + Math.max(PAD_Y, (tile.h - stackH) / 2);

    const cx = tile.x + tile.w / 2;
    const logo = { x: cx - LOGO_W / 2, y, w: LOGO_W, h: LOGO_H };
    y += LOGO_H + GAP_LOGO;

    // A headline past the floor loses WHOLE LINES rather than half of one.
    // Clipping through the middle of a row of letters looks like a bug; a
    // line that is simply not there, with the warning saying so, is the
    // same answer the Text card gives and reads as a decision. The lines
    // that remain are centred in the area they have.
    const perLine = LEAD * size;
    const fits = Math.max(1, Math.floor((room - (block.band.asc + block.band.desc))
                                        / perLine) + 1);
    const shown = block.lines.slice(0, fits);
    const hidden = block.lines.length - shown.length;
    const used = block.band.asc + block.band.desc + (shown.length - 1) * perLine;
    const area = { x: tile.x, y, w: tile.w, h: Math.min(used, room) };
    const headBaselines = shown.map((t, i) => ({
      text: t, baseline: y + block.band.asc + i * perLine,
    }));
    y += Math.min(used, room);

    let date = null;
    if (model.date) {
      y += GAP_DATE;
      date = { text: model.date, baseline: y + dateBand.asc, size: DATE.size };
      y += dateH;
    }
    let arrowAt = null;
    if (arrow) {
      y += GAP_ARROW;
      arrowAt = { x: cx - arrow.w / 2, cy: y + arrow.h / 2, w: arrow.w, h: arrow.h };
      y += arrow.h;
    }

    return { tile, tiles: tiles(), inner, size, lines: headBaselines, logo, date,
             arrow: arrowAt, overflow, stackH, room, block: block.h, area, hidden,
             allLines: block.lines,
             grid: { MARGIN, GUTTER, COL, ROW, HEAD_W } };
  }

  /* ---------- drawing ---------- */

  function render() {
    const l = layout();
    lastLayout = l;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    l.tiles.forEach((t, i) => {
      const panel = model.photos[i];
      ctx.save();
      ctx.beginPath();
      ctx.rect(t.x, t.y, t.w, t.h);
      ctx.clip();
      if (panel && panel.img) {
        core.drawPanelImage(panel, { minX: t.x, maxX: t.x + t.w, minY: t.y, maxY: t.y + t.h });
      } else {
        ctx.fillStyle = TILE_BG;
        ctx.fillRect(t.x, t.y, t.w, t.h);
      }
      ctx.restore();
    });

    // The tile a file is about to land in. Transient editing feedback, like
    // the headline card's own tint, and it is drawn here rather than in the
    // shared path because render() returns before that one for a cover.
    if (dropTarget >= 0 && dropTarget < l.tiles.length) {
      const t = l.tiles[dropTarget];
      ctx.save();
      ctx.fillStyle = 'rgba(31, 111, 235, 0.22)';
      ctx.fillRect(t.x, t.y, t.w, t.h);
      ctx.strokeStyle = 'rgba(31, 111, 235, 0.95)';
      ctx.lineWidth = 6;
      ctx.setLineDash([18, 12]);
      ctx.strokeRect(t.x + 3, t.y + 3, t.w - 6, t.h - 6);
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = CORAL;
    ctx.fillRect(l.tile.x, l.tile.y, l.tile.w, l.tile.h);
    ctx.restore();

    core.drawLogo(l.logo.x, l.logo.y);

    const cx = l.tile.x + l.tile.w / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(l.area.x, l.area.y, l.area.w, l.area.h);
    ctx.clip();
    ctx.fillStyle = PAPER;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    core.setStyle({ ...HEAD, size: l.size }, l.size);
    for (const ln of l.lines) ctx.fillText(ln.text, cx, ln.baseline);
    ctx.restore();

    if (l.date) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(l.tile.x, l.tile.y, l.tile.w, l.tile.h);
      ctx.clip();
      ctx.fillStyle = PAPER;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      core.setStyle(DATE, DATE.size);
      ctx.fillText(l.date.text, cx, l.date.baseline);
      ctx.restore();
    }

    if (l.arrow) core.drawArrow(l.arrow.x, l.arrow.cy, ARROW_SIZE);

    report(l);
  }

  function report(l) {
    if (!sizeNote) return;
    if (l.overflow) {
      const n = l.hidden;
      sizeNote.className = 'size-note warn';
      sizeNote.innerHTML = '<span aria-hidden="true">⚠</span> The headline is too long for the '
        + `tile${n ? ` — ${n} line${n === 1 ? '' : 's'} will not fit` : ''}. Shorten it, or `
        + 'hide the arrow to give it a line.';
      sizeNote.title = `Set at the ${HEAD.min}px floor, the smallest the Social templates `
        + 'use for display type; the lockup and the date are not shrunk to make room.';
    } else {
      sizeNote.className = 'size-note';
      sizeNote.textContent = '';
      sizeNote.removeAttribute('title');
    }
  }

  /* ---------- the photographs ---------- */

  // Which tile is under a point on the card: pure geometry, -1 for none (the
  // headline tile included -- it is not a photo tile). The pan hit-test and
  // the file drop both read THIS, so they cannot disagree about where a tile
  // is.
  function tileAt(x, y) {
    const t = tiles();
    for (let i = 0; i < t.length; i++) {
      if (x >= t[i].x && x <= t[i].x + t[i].w && y >= t[i].y && y <= t[i].y + t[i].h) return i;
    }
    return -1;
  }

  // The same point, for dragging a photo about: only a tile that HOLDS one.
  function panelAt(x, y) {
    const i = tileAt(x, y);
    if (i < 0 || !model.photos[i]) return null;
    return { panel: model.photos[i], rect: tiles()[i], index: i };
  }

  // Hovering a tile with a file over it. Returns whether anything changed, so
  // a dragover -- which fires continuously -- only costs a render when the
  // pointer crosses from one tile to another.
  function setDropTarget(i) {
    const n = (i === null || i === undefined || i < 0) ? -1 : i;
    if (n === dropTarget) return false;
    dropTarget = n;
    return true;
  }

  // A file dropped on the card goes to the tile under the pointer, and
  // nowhere if that is the headline tile or the margin.
  function dropAt(x, y, file) {
    const i = tileAt(x, y);
    if (i < 0) return false;
    loadInto(i, file);
    return true;
  }

  function beginDrag(x, y) {
    const hit = panelAt(x, y);
    if (!hit) return false;
    drag = { ...hit, startX: x, startY: y,
             panX: hit.panel.panX, panY: hit.panel.panY };
    return true;
  }

  // The pan is a fraction of the TILE, not of the canvas, so a drag moves
  // the photograph by the distance the pointer travelled whichever tile it
  // is in.
  function dragTo(x, y) {
    if (!drag) return false;
    drag.panel.panX = (drag.panX * drag.rect.w + (x - drag.startX)) / drag.rect.w;
    drag.panel.panY = (drag.panY * drag.rect.h + (y - drag.startY)) / drag.rect.h;
    return true;
  }

  function endDrag() { drag = null; }

  function blankPanel(img) {
    return { img, scaleMultiplier: 1, panX: 0, panY: 0, quarter: 0, fine: 0 };
  }

  function loadInto(i, file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      model.photos[i] = blankPanel(img);
      URL.revokeObjectURL(url);
      buildEditor();
      host.render();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  /* ---------- the editor ---------- */

  const FINE_RANGE = 15;
  const MAX_ZOOM = 3;

  function iconBtn(cls, html, label, fn, off) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = html;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.disabled = !!off;
    b.addEventListener('click', fn);
    return b;
  }

  // The preview is a small CANVAS drawn from the decoded photograph, not an
  // <img> pointing at its source: loadInto() revokes the object URL as soon
  // as the image has decoded, so a second element asking the browser to
  // fetch that URL again would come back empty. Drawing the decoded bitmap
  // needs no URL at all, and works the same for setPhoto()'s data URLs.
  const THUMB_W = 44;
  const THUMB_H = Math.round(THUMB_W * ROW / COL);   // the tile's own 360:460

  function paintThumb(cv, img) {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const sc = Math.max(cv.width / iw, cv.height / ih);
    const w = iw * sc, h = ih * sc;
    g.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
  }

  const ARC = (d) => '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
    + `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5"`
    + ' stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARC_L = 'M3.4 8a4.6 4.6 0 1 1 1.35 3.25M3.4 4.6v3.4h3.4';
  const ARC_R = 'M12.6 8a4.6 4.6 0 1 0-1.35 3.25M12.6 4.6v3.4H9.2';

  function photoSlot(i) {
    const panel = model.photos[i];
    const on = !!(panel && panel.img);

    const slot = document.createElement('div');
    slot.className = 'cover-slot' + (on ? ' has-image' : '');
    slot.dataset.slot = String(i + 1);

    const head = document.createElement('div');
    head.className = 'cover-slot-head';
    const name = document.createElement('span');
    name.className = 'cover-slot-name';
    name.textContent = `Photo ${i + 1}`;
    head.appendChild(name);

    // The preview doubles as the button: clicking the frame picks a photo,
    // which is the gesture the thumbnail already invites.
    const thumb = document.createElement('canvas');
    thumb.className = 'cover-thumb';
    thumb.width = THUMB_W * 2;
    thumb.height = THUMB_H * 2;
    thumb.setAttribute('aria-hidden', 'true');
    if (on) paintThumb(thumb, panel.img);
    const frame = document.createElement('label');
    frame.className = 'cover-thumb-frame' + (on ? ' has-image' : '');
    frame.htmlFor = `coverFile${i + 1}`;
    frame.appendChild(thumb);
    head.appendChild(frame);

    // The native input stays -- it is what opens the picker, it is reachable
    // from the keyboard through its label, and it keeps its id -- but the
    // visible control is the label, whose words are what say a photo can be
    // swapped at any time.
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.className = 'file-input cover-file';
    file.id = `coverFile${i + 1}`;
    file.setAttribute('aria-label', `Photo ${i + 1} image`);
    file.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      // Clear the input, or choosing the SAME file again fires no change at
      // all -- which is exactly the "replace it with that one after all"
      // case this is here to serve.
      e.target.value = '';
      if (f) loadInto(i, f);
    });
    head.appendChild(file);

    const pick = document.createElement('label');
    pick.className = 'cover-pick';
    pick.htmlFor = `coverFile${i + 1}`;
    pick.textContent = on ? 'Replace' : 'Add photo';
    pick.title = on ? `Replace photo ${i + 1}` : `Choose or drop photo ${i + 1}`;
    head.appendChild(pick);

    head.appendChild(iconBtn('rot-btn cover-clear', '&#10005;', `Remove photo ${i + 1}`, () => {
      model.photos[i] = null;
      buildEditor();
      host.render();
    }, !on));
    slot.appendChild(head);

    // The slot is a drop zone in its own right, wired exactly as the headline
    // card's upload slot is, so a file can go either to the panel or to the
    // tile on the card.
    slot.addEventListener('dragover', (e) => {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      slot.classList.add('drag-over');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault(); slot.classList.remove('drag-over');
      loadInto(i, e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    const row = document.createElement('div');
    row.className = 'zoom-row cover-row';
    const zl = document.createElement('span');
    zl.textContent = 'Zoom';
    const zoom = document.createElement('input');
    zoom.type = 'range'; zoom.min = '1'; zoom.max = String(MAX_ZOOM); zoom.step = '0.01';
    zoom.className = 'cover-zoom';
    zoom.value = String(on ? panel.scaleMultiplier : 1);
    zoom.disabled = !on;
    zoom.setAttribute('aria-label', `Photo ${i + 1} zoom`);
    zoom.addEventListener('input', () => {
      if (!model.photos[i]) return;
      model.photos[i].scaleMultiplier = parseFloat(zoom.value);
      host.render();
    });
    row.appendChild(zl); row.appendChild(zoom);
    row.appendChild(iconBtn('rot-btn', ARC(ARC_L), `Rotate photo ${i + 1} left`,
                            () => turn(i, -1), !on));
    row.appendChild(iconBtn('rot-btn', ARC(ARC_R), `Rotate photo ${i + 1} right`,
                            () => turn(i, 1), !on));
    slot.appendChild(row);

    const fineRow = document.createElement('div');
    fineRow.className = 'zoom-row cover-row';
    const fl = document.createElement('span');
    fl.textContent = 'Fine';
    const fine = document.createElement('input');
    fine.type = 'range';
    fine.min = String(-FINE_RANGE); fine.max = String(FINE_RANGE); fine.step = '0.5';
    fine.className = 'cover-fine';
    fine.value = String(on ? (panel.fine || 0) : 0);
    fine.disabled = !on;
    fine.setAttribute('aria-label', `Photo ${i + 1} fine rotation, degrees`);
    fine.addEventListener('input', () => {
      if (!model.photos[i]) return;
      model.photos[i].fine = parseFloat(fine.value) || 0;
      host.render();
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'rot-reset';
    reset.textContent = 'Reset';
    reset.title = `Put photo ${i + 1} back to its original orientation`;
    reset.disabled = !on;
    reset.addEventListener('click', () => {
      if (!model.photos[i]) return;
      model.photos[i].quarter = 0;
      model.photos[i].fine = 0;
      buildEditor();
      host.render();
    });
    fineRow.appendChild(fl); fineRow.appendChild(fine); fineRow.appendChild(reset);
    slot.appendChild(fineRow);

    return slot;
  }

  function turn(i, dir) {
    const panel = model.photos[i];
    if (!panel) return;
    panel.quarter = (((panel.quarter || 0) + dir) % 4 + 4) % 4;
    host.render();
  }

  function buildEditor() {
    if (!editor) return;
    editor.textContent = '';
    for (let i = 0; i < PHOTO_COUNT; i++) editor.appendChild(photoSlot(i));
  }

  /* ---------- the engine's view of this layout ---------- */

  function getState() {
    return {
      headline: model.headline,
      date: model.date,
      arrow: model.arrow,
      photos: model.photos.map((p) => (p ? { img: p.img, scaleMultiplier: p.scaleMultiplier,
                                             panX: p.panX, panY: p.panY,
                                             quarter: p.quarter || 0, fine: p.fine || 0 } : null)),
    };
  }

  function setState(st) {
    const s = st || blank();
    model.headline = s.headline || '';
    model.date = s.date || '';
    model.arrow = s.arrow !== false;
    model.photos = new Array(PHOTO_COUNT).fill(null)
      .map((_, i) => (s.photos && s.photos[i] ? { ...s.photos[i] } : null));
    syncControls();
    buildEditor();
  }

  function blank() {
    return { headline: 'What To Cook Next Week', date: 'December 6–13', arrow: true,
             photos: new Array(PHOTO_COUNT).fill(null) };
  }

  function signature(st) {
    return JSON.stringify([st.headline, st.date, st.arrow,
      st.photos.map((p) => (p ? [p.img ? p.img.src.length : 0,
                                 p.img ? p.img.src.slice(-24) : '',
                                 p.scaleMultiplier, p.panX, p.panY, p.quarter, p.fine] : null))]);
  }

  /* ---------- controls ---------- */

  let headInput = null;
  let dateInput = null;
  let arrowToggle = null;

  function syncControls() {
    if (headInput) headInput.value = model.headline;
    if (dateInput) dateInput.value = model.date;
    if (arrowToggle) arrowToggle.checked = model.arrow;
  }

  function smart(t) {
    return window.smartPunctuation ? window.smartPunctuation(t) : t;
  }

  function mount(opts) {
    ctx = opts.ctx;
    core = opts.core;
    host = opts;
    editor = document.getElementById('coverPhotos');
    sizeNote = document.getElementById('sizeNote');
    headInput = document.getElementById('coverHeadline');
    dateInput = document.getElementById('coverDate');
    arrowToggle = document.getElementById('coverArrow');

    if (headInput) {
      headInput.addEventListener('input', () => { model.headline = headInput.value; host.render(); });
      headInput.addEventListener('blur', () => {
        headInput.value = model.headline = smart(model.headline);
        host.render();
      });
    }
    if (dateInput) {
      dateInput.addEventListener('input', () => { model.date = dateInput.value; host.render(); });
      dateInput.addEventListener('blur', () => {
        dateInput.value = model.date = smart(model.date);
        host.render();
      });
    }
    if (arrowToggle) {
      arrowToggle.addEventListener('change', () => {
        model.arrow = arrowToggle.checked;
        host.render();
      });
    }
    setState(blank());
  }

  return {
    mount, render, layout: () => lastLayout || layout(),
    getState, setState, blank, signature,
    panelAt, tileAt, beginDrag, dragTo, endDrag,
    setDropTarget, dropAt,
    setHeadline: (t) => { model.headline = t; syncControls(); host.render(); },
    setDate: (t) => { model.date = t; syncControls(); host.render(); },
    setArrow: (on) => { model.arrow = !!on; syncControls(); host.render(); },
    setPhoto: (i, src) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { model.photos[i] = blankPanel(img); buildEditor(); host.render(); res(); };
      img.onerror = rej;
      img.src = src;
    }),
    clearPhoto: (i) => { model.photos[i] = null; buildEditor(); host.render(); },
    setPanel: (i, patch) => {
      if (!model.photos[i]) return;
      Object.assign(model.photos[i], patch);
      buildEditor();
      host.render();
    },
    photos: () => model.photos.map((p) => (p ? { scaleMultiplier: p.scaleMultiplier,
                                                 panX: p.panX, panY: p.panY,
                                                 quarter: p.quarter, fine: p.fine } : null)),
    count: PHOTO_COUNT,
    geom: { W, H, MARGIN, GUTTER, COL, ROW, HEAD_W, TILE_BG, CORAL, LOGO_W, LOGO_H,
            HEAD, DATE, LEAD, PAD_X, PAD_Y, GAP_LOGO, GAP_DATE, GAP_ARROW, ARROW_SIZE,
            tiles, headTile },
  };
})();
