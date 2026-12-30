(() => {
  'use strict';

  const MAX_ZOOM = 3;
  // Fixed pixel stroke weight, matching the reference exports (measured at
  // 12px on both a 2400px-wide and a 1200px-wide canvas — a flat weight,
  // not a percentage of canvas width).
  const DIVIDER_THICKNESS = 12;

  const SIZES = {
    wide: { w: 2400, h: 1200 },
    hd: { w: 1920, h: 1080 },
    square: { w: 1000, h: 1000 },
  };

  // Fixed layouts. Orientation controls how panels are arranged: side-by-side
  // (vertical dividers), top-to-bottom (horizontal dividers), or a 2x2 grid
  // (one vertical + one horizontal divider, crossing in the middle).
  //
  // `fractions` is OPTIONAL and is what makes a split UNEVEN. It is stored as
  // a proportion rather than as pixels, so one record is correct at every
  // output size the layout is offered at: the hero split is 1440/960 on the
  // 2400x1200 canvas, which is the supplied mockup, and 1152/768 on
  // 1920x1080. A layout that declares none divides evenly, which is the
  // expression this file always evaluated -- see panelEdges().
  const LAYOUTS = {
    '2': { count: 2, orientation: 'vertical' },
    'hero': { count: 2, orientation: 'vertical', fractions: [0.6, 0.4] },
    'hero-right': { count: 2, orientation: 'vertical', fractions: [0.4, 0.6] },
    '3': { count: 3, orientation: 'vertical' },
    '4': { count: 4, orientation: 'vertical' },
    '4g': { count: 4, orientation: 'grid' },
  };

  // Square output only offers the 2-split layout.
  const SQUARE_ONLY_LAYOUT = '2';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const uploadRow = document.getElementById('uploadRow');
  const splitsGroup = document.getElementById('splitsGroup');
  const sizeGroup = document.getElementById('sizeGroup');
  const filenameInput = document.getElementById('filename');
  const downloadBtn = document.getElementById('downloadBtn');

  let layoutId = '2';
  let sizeMode = 'wide';
  let panels = []; // panels[i] = { img, scaleMultiplier, panX, panY } | undefined
  let dragState = null;
  let dragHoverIndex = null; // panel index a file drag is currently over, if any

  function getDims() {
    return SIZES[sizeMode];
  }

  function getLayout() {
    return LAYOUTS[layoutId];
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // THE ONE PLACE A PANEL BOUNDARY IS COMPUTED, returning the cumulative
  // edges 0..count along the split axis. getPanelRect() reads a pair of them
  // and drawDividers() strokes the interior ones, so the rect and the line on
  // it cannot disagree -- the fault this repository already records for the
  // Cover card's tileAt(), where the pan hit test and the file drop had to
  // answer "which tile is this point in" the same way.
  //
  // With no `fractions` every edge is `extent * i / count`, which IS the
  // arithmetic both callers evaluated before this existed, so the four even
  // layouts cannot move: guard the reader, never fork the file.
  function panelEdges(layout, extent) {
    const edges = [0];
    for (let i = 0; i < layout.count; i++) {
      edges.push(layout.fractions
        ? edges[i] + extent * layout.fractions[i]
        : (extent * (i + 1)) / layout.count);
    }
    return edges;
  }

  function getPanelRect(i, w, h, layout) {
    if (layout.orientation === 'grid') {
      // 0 = top-left, 1 = top-right, 2 = bottom-left, 3 = bottom-right
      const col = i % 2;
      const row = Math.floor(i / 2);
      return { minX: (col * w) / 2, maxX: ((col + 1) * w) / 2, minY: (row * h) / 2, maxY: ((row + 1) * h) / 2 };
    }
    if (layout.orientation === 'horizontal') {
      const edges = panelEdges(layout, h);
      return { minX: 0, maxX: w, minY: edges[i], maxY: edges[i + 1] };
    }
    const edges = panelEdges(layout, w);
    return { minX: edges[i], maxX: edges[i + 1], minY: 0, maxY: h };
  }

  function pointInRect(x, y, rect) {
    return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
  }

  function panelImageMetrics(panel, bbox) {
    const bboxW = bbox.maxX - bbox.minX;
    const bboxH = bbox.maxY - bbox.minY;
    const baseScale = Math.max(bboxW / panel.img.width, bboxH / panel.img.height);
    const effScale = baseScale * panel.scaleMultiplier;
    const drawW = panel.img.width * effScale;
    const drawH = panel.img.height * effScale;
    const halfExtraW = Math.max(0, (drawW - bboxW) / 2);
    const halfExtraH = Math.max(0, (drawH - bboxH) / 2);
    const panXpx = clamp(panel.panX * bboxW, -halfExtraW, halfExtraW);
    const panYpx = clamp(panel.panY * bboxH, -halfExtraH, halfExtraH);
    return { drawW, drawH, panXpx, panYpx };
  }

  function drawPanelImage(panel, bbox) {
    const { drawW, drawH, panXpx, panYpx } = panelImageMetrics(panel, bbox);
    const centerX = bbox.minX + (bbox.maxX - bbox.minX) / 2 + panXpx;
    const centerY = bbox.minY + (bbox.maxY - bbox.minY) / 2 + panYpx;
    ctx.drawImage(panel.img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
  }

  function drawPlaceholder(bbox, index, w) {
    ctx.fillStyle = '#d8dde5';
    ctx.fillRect(bbox.minX, bbox.minY, bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);
    const cx = bbox.minX + (bbox.maxX - bbox.minX) / 2;
    const cy = bbox.minY + (bbox.maxY - bbox.minY) / 2;
    ctx.fillStyle = '#4a515c';
    ctx.font = `${Math.round(w * 0.02)}px -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Image ${index + 1}`, cx, cy);
  }

  function strokeLine(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = DIVIDER_THICKNESS;
    ctx.stroke();
  }

  function drawDividers(w, h, layout) {
    if (layout.orientation === 'grid') {
      strokeLine(w / 2, 0, w / 2, h);
      strokeLine(0, h / 2, w, h / 2);
      return;
    }
    // The interior edges, read from the same accessor the panel rects come
    // from, so the line is always drawn exactly on the boundary it divides.
    const horizontal = layout.orientation === 'horizontal';
    const edges = panelEdges(layout, horizontal ? h : w);
    for (let i = 1; i < layout.count; i++) {
      if (horizontal) strokeLine(0, edges[i], w, edges[i]);
      else strokeLine(edges[i], 0, edges[i], h);
    }
  }

  function drawDragHighlight(w, h, layout) {
    if (dragHoverIndex === null) return;
    const bbox = getPanelRect(dragHoverIndex, w, h, layout);
    const bw = bbox.maxX - bbox.minX;
    const bh = bbox.maxY - bbox.minY;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 81, 60, 0.25)';
    ctx.fillRect(bbox.minX, bbox.minY, bw, bh);
    ctx.strokeStyle = '#ff513c';
    ctx.lineWidth = Math.max(3, w * 0.006);
    ctx.setLineDash([w * 0.012, w * 0.008]);
    ctx.strokeRect(bbox.minX + ctx.lineWidth / 2, bbox.minY + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);
    ctx.restore();
  }

  function render() {
    const { w, h } = getDims();
    const layout = getLayout();
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f0f2f5';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < layout.count; i++) {
      const bbox = getPanelRect(i, w, h, layout);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bbox.minX, bbox.minY, bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);
      ctx.clip();
      const panel = panels[i];
      if (panel && panel.img) {
        drawPanelImage(panel, bbox);
      } else {
        drawPlaceholder(bbox, i, w);
      }
      ctx.restore();
    }

    drawDividers(w, h, layout);
    drawDragHighlight(w, h, layout);
  }

  function buildUploadSlots() {
    const layout = getLayout();
    uploadRow.innerHTML = '';
    for (let i = 0; i < layout.count; i++) {
      const panel = panels[i];
      const slot = document.createElement('div');
      slot.className = 'upload-slot' + (panel && panel.img ? ' has-image' : '');
      slot.dataset.index = String(i);

      const label = document.createElement('label');
      label.textContent = `Image ${i + 1}`;
      const fileId = `file-${i}`;
      label.htmlFor = fileId;

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.className = 'file-input';
      fileInput.id = fileId;
      fileInput.addEventListener('change', (e) => onFileSelected(i, e));

      const zoomRow = document.createElement('div');
      zoomRow.className = 'zoom-row';
      const zoomLabel = document.createElement('span');
      zoomLabel.textContent = 'Zoom';
      const zoomSlider = document.createElement('input');
      zoomSlider.type = 'range';
      zoomSlider.min = '1';
      zoomSlider.max = String(MAX_ZOOM);
      zoomSlider.step = '0.01';
      zoomSlider.value = String(panel && panel.img ? panel.scaleMultiplier : 1);
      zoomSlider.disabled = !(panel && panel.img);
      zoomSlider.addEventListener('input', (e) => {
        if (panels[i]) {
          panels[i].scaleMultiplier = parseFloat(e.target.value);
          render();
        }
      });

      zoomRow.appendChild(zoomLabel);
      zoomRow.appendChild(zoomSlider);
      slot.appendChild(label);
      slot.appendChild(fileInput);
      slot.appendChild(zoomRow);

      slot.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        slot.classList.add('drag-over');
      });
      slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
      slot.addEventListener('drop', (e) => {
        e.preventDefault();
        slot.classList.remove('drag-over');
        loadImageIntoPanel(i, e.dataTransfer.files && e.dataTransfer.files[0]);
      });

      uploadRow.appendChild(slot);
    }
  }

  function loadImageIntoPanel(index, file) {
    if (index === null || index === undefined || !file || !file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
      panels[index] = { img, scaleMultiplier: 1, panX: 0, panY: 0 };
      buildUploadSlots();
      render();
    };
    img.src = URL.createObjectURL(file);
  }

  function onFileSelected(index, e) {
    loadImageIntoPanel(index, e.target.files && e.target.files[0]);
  }

  function setLayout(id) {
    if (id === layoutId) return;
    if (sizeMode === 'square' && id !== SQUARE_ONLY_LAYOUT) return;
    layoutId = id;
    panels.length = getLayout().count;
    updateSplitsUI();
    buildUploadSlots();
    render();
  }

  function setSizeMode(mode) {
    if (mode === sizeMode) return;
    sizeMode = mode;
    if (sizeMode === 'square' && layoutId !== SQUARE_ONLY_LAYOUT) {
      layoutId = SQUARE_ONLY_LAYOUT;
      panels.length = getLayout().count;
      buildUploadSlots();
    }
    updateSplitsUI();
    render();
  }

  function updateSplitsUI() {
    splitsGroup.querySelectorAll('button').forEach((btn) => {
      const id = btn.dataset.value;
      btn.classList.toggle('active', id === layoutId);
      const allowed = sizeMode !== 'square' || id === SQUARE_ONLY_LAYOUT;
      btn.disabled = !allowed;
    });
    sizeGroup.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === sizeMode);
    });
  }

  splitsGroup.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => setLayout(btn.dataset.value));
  });
  sizeGroup.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => setSizeMode(btn.dataset.value));
  });

  function clientToCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const { w, h } = getDims();
    const layout = getLayout();
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    for (let i = layout.count - 1; i >= 0; i--) {
      const panel = panels[i];
      if (!panel || !panel.img) continue;
      const rect = getPanelRect(i, w, h, layout);
      if (pointInRect(x, y, rect)) {
        dragState = { index: i, startX: x, startY: y, startPanX: panel.panX, startPanY: panel.panY };
        canvas.setPointerCapture(e.pointerId);
        break;
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    const { w, h } = getDims();
    const layout = getLayout();
    const { x, y } = clientToCanvas(e.clientX, e.clientY);
    const dx = x - dragState.startX;
    const dy = y - dragState.startY;
    const panel = panels[dragState.index];
    if (!panel) return;
    const bbox = getPanelRect(dragState.index, w, h, layout);
    const bboxW = bbox.maxX - bbox.minX;
    const bboxH = bbox.maxY - bbox.minY;
    const startPanXpx = dragState.startPanX * bboxW;
    const startPanYpx = dragState.startPanY * bboxH;
    panel.panX = bboxW ? (startPanXpx + dx) / bboxW : 0;
    panel.panY = bboxH ? (startPanYpx + dy) / bboxH : 0;
    render();
  });

  function endDrag(e) {
    if (dragState && e.pointerId !== undefined) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
    dragState = null;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function panelIndexAtClientPoint(clientX, clientY) {
    const { w, h } = getDims();
    const layout = getLayout();
    const { x, y } = clientToCanvas(clientX, clientY);
    for (let i = 0; i < layout.count; i++) {
      if (pointInRect(x, y, getPanelRect(i, w, h, layout))) return i;
    }
    return null;
  }

  canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const hoverIndex = panelIndexAtClientPoint(e.clientX, e.clientY);
    if (hoverIndex !== dragHoverIndex) {
      dragHoverIndex = hoverIndex;
      render();
    }
  });

  canvas.addEventListener('dragleave', () => {
    if (dragHoverIndex !== null) {
      dragHoverIndex = null;
      render();
    }
  });

  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const index = dragHoverIndex;
    dragHoverIndex = null;
    render();
    loadImageIntoPanel(index, e.dataTransfer.files && e.dataTransfer.files[0]);
  });

  // Fallback so a drop that misses every target doesn't navigate the page away.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  downloadBtn.addEventListener('click', () => {
    const raw = filenameInput.value.trim() || 'split-image';
    const safe = raw.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'split-image';
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safe}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  updateSplitsUI();
  buildUploadSlots();
  render();
})();
