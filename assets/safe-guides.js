/* The safe areas, on screen — one implementation, both workspaces.
 *
 * `assets/safe-areas.js` says what each placement does to a card; this
 * draws it: the crop over the editing canvas, a preview of what the viewer
 * actually sees, and the warning before a download. Both engines mount it
 * the same way and hand it the same two things — the stage it lives over,
 * and a function returning the card's protected rectangles — because only
 * the engine knows what its blocks are called.
 *
 * EVERYTHING HERE IS OVERLAY. Not one pixel of it is drawn on the card's
 * canvas, so a guide can never reach the exported JPG and the recorded
 * hashes cannot move. The preview is a SECOND canvas that copies out of
 * the first, which is also why it shows the real crop rather than a
 * resized picture of the whole card: it is the pixels Instagram keeps.
 */
window.SafeGuides = (() => {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';
  const STORE = 'today-placement';
  let live = null;

  function el(tag, cls, attrs) {
    const n = document.createElementNS(SVGNS, tag);
    if (cls) n.setAttribute('class', cls);
    for (const k in attrs || {}) n.setAttribute(k, String(attrs[k]));
    return n;
  }

  function create(opts) {
    const { stage, W, H, rects } = opts;
    const SA = window.SafeAreas;
    if (!stage || !SA) return null;

    // ---- the layer over the card
    const layer = document.createElementNS(SVGNS, 'svg');
    layer.setAttribute('class', 'safe-layer');
    layer.setAttribute('viewBox', `0 0 ${W} ${H}`);
    layer.setAttribute('aria-hidden', 'true');
    stage.appendChild(layer);

    // ---- the controls, in the WORKSPACE column beside the card list.
    // Not in the centre column, which has no height to give: the card is
    // sized off the viewport by `calc((100vh - 270px) * 0.8)` and the suite
    // pins it at 504x630 at 1440x900, so a block added under the stage
    // either shrinks the card or pushes the download button off screen --
    // both measured, both invariants. Not in the toolbar either, which is
    // a 24-column grid with about 59px of slack. The rail column is where
    // a workspace-level choice belongs anyway: this is where the graphic is
    // going, not how the card looks.
    const box = document.createElement('section');
    box.className = 'placement-panel';
    box.setAttribute('aria-label', 'Social placement');
    box.innerHTML = `
      <label for="placementSelect">Placement</label>
      <select id="placementSelect" class="select-control">
        ${SA.PLACEMENTS.map((p) => `<option value="${p.id}">${p.name}`
          + `${p.exact ? '' : ' (assumed)'}</option>`).join('')}
      </select>
      <label class="check-line"><input type="checkbox" id="placementGuides" checked>
        Show safe-area guides</label>
      <div class="placement-preview">
        <canvas id="placementCanvas" width="150" height="200"></canvas>
        <p class="placement-cap" id="placementCap">What the viewer sees</p>
      </div>
      <p class="placement-note" id="placementNote"></p>`;
    const rail = document.querySelector('.rail-col');
    const panel = document.querySelector('.export-panel');
    if (rail) rail.appendChild(box);
    else if (panel && panel.parentNode) panel.parentNode.insertBefore(box, panel);
    else document.body.appendChild(box);

    const select = box.querySelector('#placementSelect');
    const toggle = box.querySelector('#placementGuides');
    const note = box.querySelector('#placementNote');
    const cap = box.querySelector('#placementCap');
    const pv = box.querySelector('#placementCanvas');
    const pctx = pv.getContext('2d');

    let placement = 'none';
    try {
      const saved = window.localStorage.getItem(STORE);
      if (saved && SA.get(saved).id === saved) placement = saved;
    } catch (err) { /* a private window is not a reason to fail */ }
    select.value = placement;

    function paintGuides() {
      layer.textContent = '';
      const p = SA.get(placement);
      const show = toggle.checked && placement !== 'none';
      layer.style.display = show ? '' : 'none';
      if (!show) return;
      const vis = SA.visible(placement, W, H);
      const safe = SA.safe(placement, W, H);

      // What the viewer never sees, dimmed: the four bands outside the
      // visible rect, then the interface bands inside it.
      const band = (x, y, w, h, cls) => {
        if (w <= 0.01 || h <= 0.01) return;
        layer.appendChild(el('rect', cls, { x, y, width: w, height: h }));
      };
      band(0, 0, vis.x0, H, 'safe-cut');
      band(vis.x1, 0, W - vis.x1, H, 'safe-cut');
      band(vis.x0, 0, vis.w, vis.y0, 'safe-cut');
      band(vis.x0, vis.y1, vis.w, H - vis.y1, 'safe-cut');
      band(vis.x0, vis.y0, safe.x0 - vis.x0, vis.h, 'safe-ui');
      band(safe.x1, vis.y0, vis.x1 - safe.x1, vis.h, 'safe-ui');
      band(safe.x0, vis.y0, safe.w, safe.y0 - vis.y0, 'safe-ui');
      band(safe.x0, safe.y1, safe.w, vis.y1 - safe.y1, 'safe-ui');

      layer.appendChild(el('rect', 'safe-edge',
        { x: safe.x0, y: safe.y0, width: safe.w, height: safe.h }));

      // And a ring round anything that is actually outside it.
      for (const r of (rects() || [])) {
        if (!r) continue;
        if (!SA.check([r], placement, W, H).length) continue;
        layer.appendChild(el('rect', 'safe-bad',
          { x: r.x0, y: r.y0, width: r.x1 - r.x0, height: r.y1 - r.y0 }));
      }
    }

    // The preview is the REAL crop, copied out of the card's own canvas,
    // never the whole card scaled down: the point of it is to show which
    // pixels survive.
    function paintPreview() {
      const card = document.getElementById('canvas');
      const vis = SA.visible(placement, W, H);
      const ar = vis.w / vis.h;
      pv.width = Math.round(200 * ar);
      pv.height = 200;
      pctx.clearRect(0, 0, pv.width, pv.height);
      if (!card) return;
      pctx.drawImage(card, vis.x0, vis.y0, vis.w, vis.h, 0, 0, pv.width, pv.height);
      const p = SA.get(placement);
      cap.textContent = placement === 'none' ? 'The card as exported'
        : `What ${p.name} shows`;
    }

    function paintNote() {
      const p = SA.get(placement);
      const warn = SA.warning(rects(), placement, W, H);
      note.className = 'placement-note' + (warn ? ' warn' : '');
      if (warn) {
        note.innerHTML = `<span aria-hidden="true">⚠</span> ${warn}`;
        note.title = p.note || '';
        return;
      }
      note.textContent = p.note || '';
      note.title = '';
    }

    function refresh() { paintGuides(); paintPreview(); paintNote(); }

    select.addEventListener('change', () => {
      placement = SA.get(select.value).id;
      try { window.localStorage.setItem(STORE, placement); } catch (err) { /* noop */ }
      refresh();
    });
    toggle.addEventListener('change', refresh);

    // Repaint with the card. The hook is CHAINED rather than assigned: the
    // workspace already uses it to refresh its thumbnails.
    const prev = window.__cardRendered;
    window.__cardRendered = function () {
      if (typeof prev === 'function') prev.apply(this, arguments);
      refresh();
    };

    live = {
      refresh,
      placement: () => placement,
      setPlacement: (id) => { select.value = SA.get(id).id; placement = SA.get(id).id; refresh(); },
      setGuides: (on) => { toggle.checked = !!on; refresh(); },
      guidesOn: () => toggle.checked,
      warning: () => SA.warning(rects(), placement, W, H),
      preview: pv,
    };
    refresh();
    return live;
  }

  // Asked by each engine's download handler, before it writes anything.
  // Silent on a card with nothing wrong with it, which is the common case.
  function confirmExport() {
    if (!live) return true;
    const warn = live.warning();
    if (!warn) return true;
    return window.confirm(`${warn}\n\nIt will be cropped or covered in that placement. `
      + 'Download anyway?');
  }

  // It MOUNTS ITSELF, at the end of the page's scripts, and that is an
  // ordering fact rather than a preference: the engine boots before this
  // file is parsed, and the workspace sets `__cardRendered` after that, so
  // a layer created any earlier would either find no engine or have its
  // hook overwritten by the rail's.
  function autoMount() {
    const stage = document.getElementById('stage');
    const canvas = document.getElementById('canvas');
    const engine = window.__card || window.__food;
    if (!stage || !canvas || !engine || typeof engine.protectedRects !== 'function') return;
    create({ stage, W: canvas.width, H: canvas.height, rects: engine.protectedRects });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount);
  } else {
    autoMount();
  }

  return { create, confirmExport, current: () => live };
})();
