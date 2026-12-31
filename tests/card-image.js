// The Carousel Builder's supporting image: a photograph placed on the card
// and moved directly, the way a bubble is.
//
// The two claims worth proving are that it behaves like the bubble -- click
// to select, drag to move, corners to resize, Shift to pan -- and that the
// guard rails hold: it never covers the type or the lockup, and it can never
// be stuck behind the type, because the thing that is clicked is a node in
// the overlay rather than pixels on the canvas.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;
// An 8x6 PNG, for the one check that goes through the real file input
// rather than the engine's own setter.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGPQqAjAihgGUgIAKNktAZ5Aedw'
          + 'AAAAASUVORK5CYII=';
// The words of a warning, without the glyph the icon span carries.
const words = (s) => String(s).replace(/^\u26a0\s*/, '').trim();
// The one message the brief specifies, verbatim.
const TOO_LONG = 'The content is too long to accommodate an image. '
               + 'Please shorten the text before adding an image.';

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card, { timeout: 20000 });
  await page.waitForTimeout(500);

  const geom = await page.evaluate(() => window.__card.geom);
  const EDGE = geom.BUBBLE_EDGE, CLEAR = geom.BUBBLE_CLEAR;

  await page.evaluate(() => {
    window.T = {
      photo: (w, h) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const q = c.getContext('2d');
        // Mid-tones: neither can be mistaken for white or charcoal type.
        q.fillStyle = '#1d7f3f'; q.fillRect(0, 0, w, h);
        q.fillStyle = '#8fd4a6'; q.fillRect(0, 0, Math.round(w / 4), Math.round(h / 4));
        return c.toDataURL('image/png');
      },
      put: async (shape, w, h) => {
        const img = new Image();
        await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = window.T.photo(w, h); });
        const f = window.__card.setSupportImage(img, shape);
        await new Promise((r) => setTimeout(r, 300));
        return f;
      },
      inkIn: (r, inset) => {
        const g = document.getElementById('canvas').getContext('2d');
        const x0 = Math.round(r.x0) + (inset || 0), y0 = Math.round(r.y0) + (inset || 0);
        const w = Math.round(r.w) - 2 * (inset || 0), h = Math.round(r.h) - 2 * (inset || 0);
        if (w <= 0 || h <= 0) return 0;
        const d = g.getImageData(x0, y0, w, h).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          if ((R > 235 && G > 235 && B > 235) || (R < 90 && G < 95 && B < 105)) n++;
        }
        return n;
      },
      // Which rows of a band carry type ink, so a block in the copy can be
      // shown to sit BETWEEN two paragraphs rather than merely somewhere.
      inkRows: (y0, y1) => {
        const g = document.getElementById('canvas').getContext('2d');
        const h = Math.max(0, Math.round(y1) - Math.round(y0));
        if (!h) return 0;
        const d = g.getImageData(0, Math.round(y0), 1200, h).data;
        let rows = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < 1200; x++) {
            const i = (y * 1200 + x) * 4;
            if (d[i] < 90 && d[i + 1] < 95 && d[i + 2] < 105) { rows++; break; }
          }
        }
        return rows;
      },
    };
  });

  const setStyle = async (s) => {
    await page.evaluate((s) => window.__carousel.setStyle(s), s);
    await page.waitForTimeout(400);
  };
  const put = (shape, w, h) => page.evaluate(
    ({ shape, w, h }) => window.T.put(shape, w, h), { shape, w, h });

  /* ---- it lands somewhere legal, at the brief's size ---- */

  await setStyle('headline');
  let f = await put('horizontal', 1200, 900);
  ok(near(f.w, 840, 1) && near(f.h, 630, 1),
     `a horizontal frame starts at 70% of the canvas, 4:3 -> ${Math.round(f.w)}x${Math.round(f.h)}`);
  ok(f.x0 >= EDGE - 0.5 && f.y0 >= EDGE - 0.5
     && f.x1 <= 1200 - EDGE + 0.5 && f.y1 <= 1500 - EDGE + 0.5,
     `inside the card's margins -> x ${f.x0}..${f.x1}, y ${f.y0}..${f.y1}`);

  /* ---- the three shapes, and cycling between them ---- */

  const shapes = await page.evaluate(async () => {
    const out = [];
    for (const sh of ['horizontal', 'square', 'vertical', 'square', 'horizontal']) {
      window.__card.setSupportShape(sh);
      await new Promise((r) => setTimeout(r, 200));
      const q = window.__card.supportFrame();
      out.push({ sh, ar: q ? +(q.w / q.h).toFixed(3) : null,
                 area: q ? Math.round(q.w * q.h / 1000) : null });
    }
    return out;
  });
  const want = { horizontal: 1.333, square: 1, vertical: 0.75 };
  ok(shapes.every((x) => x.ar !== null && near(x.ar, want[x.sh], 0.005)),
     `each shape holds its ratio exactly -> ${shapes.map((x) => `${x.sh} ${x.ar}`).join(', ')}`);
  ok(shapes.every((x) => x.area !== null),
     'and cycling through them never leaves the image unplaced');
  const areas = shapes.map((x) => x.area);
  ok(Math.max(...areas) / Math.min(...areas) < 1.2,
     `switching shape keeps the picture's visual weight rather than growing or `
     + `shrinking it -> areas ${areas.join('k, ')}k`);

  /* ---- the guard rails ---- */

  await page.evaluate(() => window.__card.setSupportShape('horizontal'));
  await page.waitForTimeout(250);

  const intoText = await page.evaluate(() => window.__card.moveSupport(100, 1150));
  ok(intoText.blocked,
     'dragged into the headline, the move is reported blocked rather than allowed');
  f = await page.evaluate(() => window.__card.supportFrame());
  let ink = await page.evaluate((r) => window.T.inkIn(r, 2), f);
  ok(ink === 0,
     `and the frame is pushed to the nearest legal spot, with no type ink inside it `
     + `-> ${ink} pixels at y ${Math.round(f.y0)}`);

  const far = await page.evaluate(() => [
    window.__card.moveSupport(-5000, -5000),
    window.__card.moveSupport(5000, 5000),
  ]);
  ok(far.every((d) => d.frame.x0 >= EDGE - 0.5 && d.frame.y0 >= EDGE - 0.5
                   && d.frame.x1 <= 1200 - EDGE + 0.5 && d.frame.y1 <= 1500 - EDGE + 0.5),
     `dragged far past every edge it stays inside the margins -> `
     + far.map((d) => `${Math.round(d.frame.x0)},${Math.round(d.frame.y0)}`).join(' and '));
  ok(far.every((d) => Math.abs((d.frame.x0 + d.frame.w / 2) - 600) < 0.5),
     `and a sideways drag moves it nowhere: the frame stays on the card's axis `
     + `-> centre ${far.map((d) => Math.round(d.frame.x0 + d.frame.w / 2)).join(' and ')}`);

  /* ---- above AND below centred text, which is the point ---- */

  const bothSides = await page.evaluate(async () => {
    // Centred copy, which is the case the brief describes: a default headline
    // card is bottom-anchored with the lockup under it, so there is genuinely
    // no room below its copy for anything.
    window.__card.setAlign(null, 'center');
    window.__card.setSupportShape('square');
    await new Promise((r) => setTimeout(r, 300));
    window.__card.resizeSupport('se', -180, -180);
    const up = window.__card.moveSupport(300, 60);
    const upY = up.frame.y0;
    const down = window.__card.moveSupport(300, 1400);
    const out = { upY, downY: down.frame.y0, upBlocked: up.blocked };
    window.__card.setAlign(null, 'original');   // back to the default composition
    await new Promise((r) => setTimeout(r, 300));
    return out;
  });
  ok(!bothSides.upBlocked && bothSides.downY > bothSides.upY + 100,
     `the image moves above AND below the centred copy -> y ${Math.round(bothSides.upY)} `
     + `then y ${Math.round(bothSides.downY)}`);

  /* ---- the type moves, and the picture answers ---- */

  // A frame the moved type still CLEARS is left exactly where it was: a
  // position the writer chose is not overridden for tidiness.
  const stays = await page.evaluate(async () => {
    window.__card.setAlign(null, 'original');
    await new Promise((r) => setTimeout(r, 250));
    await window.T.put('square', 900, 900);
    // Small, and high on the card, so the centred composition still clears it.
    window.__card.resizeSupport('se', -300, -300);
    const a = window.__card.moveSupport(170, 60).frame;
    window.__card.setAlign(null, 'center');
    await new Promise((r) => setTimeout(r, 350));
    const b = window.__card.supportFrame();
    window.__card.setAlign(null, 'original');
    await new Promise((r) => setTimeout(r, 300));
    return { a, b, ink: window.T.inkIn(b, 2) };
  });
  ok(stays.b && stays.a.x0 === stays.b.x0 && stays.a.y0 === stays.b.y0 && stays.ink === 0,
     `a frame the moved type still clears keeps the height the writer gave it -> `
     + `y ${Math.round(stays.a.y0)} both times`);

  // One the moved type runs into is re-placed, at every placement and in
  // every shape, with the headline long and short. The claim is the brief's:
  // the picture never overlaps the headline, whatever the headline does.
  const answers = await page.evaluate(async () => {
    const out = [];
    const long = 'A headline long enough to run to several lines on the card '
               + 'and take most of the room with it';
    for (const copy of ['Short headline', long]) {
      const st = window.__card.getState();
      st.text = { ...st.text, headline: copy };
      window.__card.setState(st);
      await new Promise((r) => setTimeout(r, 350));
      for (const shape of ['horizontal', 'square', 'vertical']) {
        await window.T.put(shape, 1200, 900);
        for (const place of ['original', 'top', 'center']) {
          window.__card.setAlign(null, place);
          await new Promise((r) => setTimeout(r, 320));
          const f = window.__card.supportFrame();
          out.push({ copy: copy.length, shape, place,
                     held: window.__card.supportHomeless(),
                     ink: f ? window.T.inkIn(f, 2) : 0,
                     y: f ? Math.round(f.y0) : null });
        }
      }
    }
    window.__card.setAlign(null, 'original');
    await new Promise((r) => setTimeout(r, 300));
    return out;
  });
  ok(answers.every((r) => r.ink === 0),
     `the picture never overlaps the headline, at any placement or shape `
     + `-> ${answers.filter((r) => r.ink).length} of ${answers.length} with ink inside`);
  ok(answers.every((r) => r.y !== null || r.held),
     `and where there is no room for it at all it is held rather than left on the type `
     + `-> ${answers.filter((r) => r.held).length} held of ${answers.length}`);

  /* ---- the inset image is anchored to the type, on every style ---- */

  // The measure each style sets its copy in: the headline and text cards'
  // 1000px box inset 100, the quote card's own 1040 inset 80. The frame
  // lives in that box, so these are the two numbers a left-aligned picture
  // can start on.
  const MEASURE_LEFT = { headline: 100, quote: 80, text: 100 };
  const anchored = [];
  for (const style of ['headline', 'quote', 'text']) {
    await setStyle(style);
    if (style === 'text') {
      // Short copy, so every shape has somewhere to go and the check is
      // about the anchor rather than about the room.
      await page.evaluate(async () => {
        const st = window.__card.getState();
        st.text = { ...st.text, textHead: 'A short headline',
                    body: '<div>One short paragraph.</div>' };
        window.__card.setState(st);
        await new Promise((r) => setTimeout(r, 400));
      });
    }
    for (const h of ['center', 'left']) {
      for (const shape of ['horizontal', 'square', 'vertical']) {
        const f = await page.evaluate(async ({ h: hh, shape: sh }) => {
          window.__card.clearSupportImage();
          window.__card.setAlign(hh, null);
          await new Promise((r) => setTimeout(r, 200));
          await window.T.put(sh, 1200, 900);
          const q = window.__card.supportFrame();
          return q ? { x0: q.x0, w: q.w, centre: q.x0 + q.w / 2 } : null;
        }, { h, shape });
        anchored.push({ style, h, shape, f });
      }
    }
    await page.evaluate(() => window.__card.setAlign('center', null));
  }
  ok(anchored.every((a) => a.f),
     `a picture finds a place on every style, alignment and shape `
     + `-> ${anchored.filter((a) => !a.f).length} of ${anchored.length} with none`);
  const centred = anchored.filter((a) => a.h === 'center');
  ok(centred.every((a) => a.f && Math.abs(a.f.centre - 600) < 0.5),
     `centred type centres the picture on the card's axis, every time `
     + `-> ${[...new Set(centred.map((a) => a.f && Math.round(a.f.centre)))].join(', ')}`);
  const lefts = anchored.filter((a) => a.h === 'left');
  ok(lefts.every((a) => a.f && Math.abs(a.f.x0 - MEASURE_LEFT[a.style]) < 0.5),
     `left-aligned type puts its left edge on the copy's own left edge `
     + `-> ${lefts.map((a) => `${a.style[0]}${Math.round(a.f.x0)}`).join(' ')}`);

  // Resizing must not walk it off the anchor -- the thing a writer would
  // otherwise have to correct by hand after every drag of a corner.
  const keeps = await page.evaluate(async () => {
    window.__carousel.setStyle('headline');
    await new Promise((r) => setTimeout(r, 450));
    const out = { centre: [], left: [] };
    for (const [h, key] of [['center', 'centre'], ['left', 'left']]) {
      window.__card.clearSupportImage();
      window.__card.setAlign(h, null);
      await new Promise((r) => setTimeout(r, 200));
      await window.T.put('square', 900, 900);
      for (const c of ['nw', 'ne', 'se', 'sw']) {
        window.__card.resizeSupport(c, c === 'nw' || c === 'sw' ? 40 : -40,
                                       c === 'nw' || c === 'ne' ? 40 : -40);
        const f = window.__card.supportFrame();
        out[key].push(key === 'centre' ? Math.round(f.x0 + f.w / 2) : Math.round(f.x0));
      }
    }
    return out;
  });
  ok(keeps.centre.every((v) => v === 600) && keeps.left.every((v) => v === 100),
     `and it holds the anchor through a resize from all four corners `
     + `-> centred ${keeps.centre.join(',')} and left ${keeps.left.join(',')}`);

  // The whole point of making it automatic: changing Align moves the
  // picture, in the same render, without touching anything else about it.
  const flip = await page.evaluate(async () => {
    window.__card.clearSupportImage();
    window.__card.setAlign('center', 'original');
    await new Promise((r) => setTimeout(r, 250));
    await window.T.put('square', 900, 900);
    window.__card.panSupport(40, 20);
    const a = { ...window.__card.supportState(), f: window.__card.supportFrame() };
    window.__card.setAlign('left', null);          // one render, no waiting
    const b = { ...window.__card.supportState(), f: window.__card.supportFrame() };
    window.__card.setAlign('center', null);
    await new Promise((r) => setTimeout(r, 200));
    const c = { ...window.__card.supportState(), f: window.__card.supportFrame() };
    return { a, b, c };
  });
  ok(Math.round(flip.a.f.x0) === 300 && Math.round(flip.b.f.x0) === 100
     && Math.round(flip.c.f.x0) === 300,
     `switching Align re-places it at once, and switching back puts it back `
     + `-> x ${Math.round(flip.a.f.x0)} then ${Math.round(flip.b.f.x0)} then `
     + `${Math.round(flip.c.f.x0)}`);
  ok(near(flip.a.w, flip.b.w, 0.01) && flip.a.panX === flip.b.panX
     && flip.a.panY === flip.b.panY && flip.a.scaleMultiplier === flip.b.scaleMultiplier
     && flip.a.shape === flip.b.shape && flip.a.f.y0 === flip.b.f.y0,
     `with the size, the crop, the zoom, the shape and the height all untouched `
     + `-> ${Math.round(flip.b.w)}px, pan ${flip.b.panX.toFixed(3)}, y ${Math.round(flip.b.f.y0)}`);

  /* ---- a bubble and the inset image keep off each other ---- */

  // Neither knew about the other until now, so each could be dropped on top
  // of the other. The test is the brief's words: no overlap, from either
  // side, with the clearance both features already use.
  const pair = await page.evaluate(async () => {
    const clearOf = (f, b, pad) => {
      const dx = Math.max(f.x0 - pad - b.cx, 0, b.cx - (f.x1 + pad));
      const dy = Math.max(f.y0 - pad - b.cy, 0, b.cy - (f.y1 + pad));
      return Math.hypot(dx, dy) >= b.r - 0.5;
    };
    window.__carousel.setStyle('headline');
    await new Promise((r) => setTimeout(r, 450));
    window.__card.clearSupportImage();
    window.__card.setAlign('center', 'original');
    await window.T.put('square', 900, 900);
    // Small enough that a 433px bubble and the picture can both be on the
    // card at once: the check is the keep-out, not the room.
    window.__card.resizeSupport('se', -320, -320);
    await new Promise((r) => setTimeout(r, 250));
    const f = window.__card.supportFrame();
    const c = document.createElement('canvas'); c.width = 400; c.height = 400;
    const q = c.getContext('2d'); q.fillStyle = '#b03a2e'; q.fillRect(0, 0, 400, 400);
    await window.__card.addBubble(0, c.toDataURL('image/png'));
    await new Promise((r) => setTimeout(r, 300));
    // aim the bubble at the middle of the picture
    window.__card.moveBubble(0, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2);
    await new Promise((r) => setTimeout(r, 250));
    const b = window.__card.bubbles()[0];
    const stillPlaced = !!window.__card.supportFrame();
    const onPhoto = window.__card.bubbleLegal(0, (f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2);
    // and now the picture at the bubble
    const d = window.__card.moveSupport(0, b.cy - f.h / 2);
    await new Promise((r) => setTimeout(r, 250));
    const f2 = window.__card.supportFrame();
    const out = { bubbleClear: clearOf(f, b, 40), onPhoto, stillPlaced,
                  frameClear: f2 ? clearOf(f2, b, 40) : true, blocked: d ? d.blocked : null,
                  b: { cx: Math.round(b.cx), cy: Math.round(b.cy) } };
    window.__card.removeBubble(0);
    await new Promise((r) => setTimeout(r, 200));
    return out;
  });
  ok(pair.stillPlaced,
     'a bubble arriving does not push the picture off the card');
  ok(pair.onPhoto === false,
     'the middle of the picture is not a legal place for a bubble');
  ok(pair.bubbleClear,
     `a bubble dragged onto the picture stops clear of it -> centre `
     + `${pair.b.cx},${pair.b.cy}`);
  ok(pair.frameClear && pair.blocked === false,
     `and the picture dragged onto a bubble is PUSHED clear of it rather than `
     + `refused -- which is what says the escape converges on a round blocker`);

  /* ---- the two editing modes, and the control that names them ---- */

  // The frame and the photograph inside it have always both been movable;
  // what was missing was any way to tell. The claim here is that the toggle
  // switches which one a plain drag moves -- so a writer adjusting a crop
  // can never move the frame by accident.
  const modes = await (async () => {
    await setStyle('headline');
    await page.evaluate(async () => {
      window.__card.clearSupportImage();
      window.__card.setAlign('center', 'original');
      await new Promise((r) => setTimeout(r, 200));
      await window.T.put('square', 1400, 1400);
      window.__card.resizeSupport('se', -200, -200);
      await new Promise((r) => setTimeout(r, 200));
      window.__card.setSupportAdjust(true);
      await new Promise((r) => setTimeout(r, 200));
    });
    const mid = await page.evaluate(() => {
      const f = window.__card.supportFrame();
      const c = document.getElementById('canvas').getBoundingClientRect();
      return { x: c.left + ((f.x0 + f.w / 2) / 1200) * c.width,
               y: c.top + ((f.y0 + f.h / 2) / 1500) * c.height,
               frame: f, pan: window.__card.supportState().panY,
               cls: document.querySelector('.image-hit').getAttribute('class'),
               on: window.__card.supportAdjusting() };
    });
    // a plain drag, with adjust ON
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y + 60, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({
      frame: window.__card.supportFrame(), pan: window.__card.supportState().panY }));
    // and with adjust OFF
    await page.evaluate(() => { window.__card.setSupportAdjust(false); });
    await page.waitForTimeout(200);
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x, mid.y + 60, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => ({
      frame: window.__card.supportFrame(), pan: window.__card.supportState().panY,
      cls: document.querySelector('.image-hit').getAttribute('class') }));
    return { mid, after, off };
  })();
  ok(modes.mid.on && /is-adj/.test(modes.mid.cls),
     `the Adjust control turns the second mode on, and the frame says so `
     + `-> class "${modes.mid.cls}"`);
  ok(modes.after.frame.y0 === modes.mid.frame.y0 && modes.after.pan !== modes.mid.pan,
     `with it on, a drag moves the PHOTOGRAPH and leaves the frame where it is `
     + `-> pan ${modes.mid.pan.toFixed(3)} to ${modes.after.pan.toFixed(3)}, y still `
     + `${Math.round(modes.after.frame.y0)}`);
  ok(modes.off.frame.y0 !== modes.after.frame.y0 && modes.off.pan === modes.after.pan
     && /is-sel/.test(modes.off.cls),
     `with it off, the same drag moves the FRAME and leaves the crop alone `
     + `-> y ${Math.round(modes.after.frame.y0)} to ${Math.round(modes.off.frame.y0)}`);

  // Part 7: the options are on screen only while that picture is selected,
  // which is what keeps a toolbar with two pictures on it the height it was.
  const gated = await page.evaluate(async () => {
    const opts = () => !document.getElementById('imageOpts').hidden;
    window.__card.selectSupport(true);
    await new Promise((r) => setTimeout(r, 150));
    const on = opts();
    window.__card.selectSupport(false);
    await new Promise((r) => setTimeout(r, 150));
    return { on, off: opts(), add: !document.getElementById('imagePick').hidden };
  });
  ok(gated.on && !gated.off && gated.add,
     'the shape, zoom and Adjust controls show only while the picture is selected, '
     + 'and Add/Replace always');

  /* ---- a photograph and a screenshot in one text card's copy ---- */

  const twoBands = await page.evaluate(async () => {
    const mk = async (w, h, col) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const q = c.getContext('2d'); q.fillStyle = col; q.fillRect(0, 0, w, h);
      const i = new Image();
      await new Promise((r) => { i.onload = r; i.src = c.toDataURL('image/png'); });
      return i;
    };
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 450));
    window.__card.clearSupportImage('photo');
    window.__card.clearSupportImage('social');
    const st = window.__card.getState();
    st.text = { ...st.text, textHead: 'A short headline',
      body: '<div>First paragraph.</div><div>Second paragraph.</div><div>Third one.</div>' };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 450));
    window.__card.setSupportImage(await mk(900, 900, '#1d7f3f'), 'square');
    await new Promise((r) => setTimeout(r, 350));
    window.__card.resizeSupport('se', -320, -320);
    window.__card.setSupportImage(await mk(1080, 320, '#b03a2e'), null, 'social');
    await new Promise((r) => setTimeout(r, 400));
    window.__card.dropSupportAt(1, 'photo');
    window.__card.dropSupportAt(3, 'social');
    await new Promise((r) => setTimeout(r, 400));
    const a = window.__card.supportFrame('photo');
    const b = window.__card.supportFrame('social');
    // the caret, on the paragraph below the upper band
    const el = document.getElementById('edBody');
    let off = null;
    if (el.childNodes[1] && el.childNodes[1].firstChild) {
      const node = el.childNodes[1].firstChild;
      const r = document.createRange();
      r.setStart(node, 0); r.setEnd(node, 1);
      const box = r.getBoundingClientRect();
      const hit = document.caretRangeFromPoint(box.left + box.width / 2,
                                               box.top + box.height / 2);
      if (hit) {
        const pre = document.createRange();
        pre.setStart(el, 0); pre.setEnd(hit.startContainer, hit.startOffset);
        off = pre.toString().length;
      }
    }
    const out = { a: a && { y: Math.round(a.y0), h: Math.round(a.h) },
                  b: b && { y: Math.round(b.y0), h: Math.round(b.h) },
                  slots: [window.__card.supportSlot('photo'), window.__card.supportSlot('social')],
                  want: el.childNodes[0].textContent.length, got: off };
    // Leave the card as the checks below expect to find it: a headline
    // card carrying one placed photograph and no screenshot.
    window.__card.clearSupportImage('social');
    window.__card.clearSupportImage('photo');
    window.__carousel.setStyle('headline');
    await new Promise((r) => setTimeout(r, 450));
    await window.T.put('square', 900, 900);
    return out;
  });
  ok(twoBands.a && twoBands.b && twoBands.slots[0] === 1 && twoBands.slots[1] === 3,
     `both pictures sit in the copy, each on its own boundary -> photo at `
     + `${twoBands.slots[0]} (y ${twoBands.a && twoBands.a.y}), screenshot at `
     + `${twoBands.slots[1]} (y ${twoBands.b && twoBands.b.y})`);
  ok(twoBands.a && twoBands.b && twoBands.a.y + twoBands.a.h < twoBands.b.y,
     'in the order the copy puts them, the earlier boundary above the later');
  ok(twoBands.got !== null && Math.abs(twoBands.got - twoBands.want) <= 1,
     `and the caret still lands on the glyphs below the first band -> offset `
     + `${twoBands.got} against ${twoBands.want}`);

  /* ---- the two names ---- */

  const names = await page.evaluate(() => ({
    // THE CONTROL'S OWN LABEL, not the button inside it. The inspector
    // replaced the bare file input with a `.btn-upload` label, so that
    // selector now finds the BUTTON, whose words are an action ("Add
    // background image"). The name of the control is the `.control-label`
    // beside it, which is what this check is about.
    background: document.querySelector('#uploadRow .control-label').textContent.trim(),
    inset: document.getElementById('imageLabel').textContent.trim(),
  }));
  ok(names.background === 'Background image' && names.inset === 'Inset image',
     `the toolbar names the two pictures apart -> "${names.background}" and `
     + `"${names.inset}"`);

  /* ---- it can never be stuck behind the type ---- */

  const hit = await page.evaluate(() => {
    const f = window.__card.supportFrame();
    const canvas = document.getElementById('canvas');
    const r = canvas.getBoundingClientRect();
    const cx = r.left + ((f.x0 + f.w / 2) / 1200) * r.width;
    const cy = r.top + ((f.y0 + f.h / 2) / 1500) * r.height;
    const el = document.elementFromPoint(cx, cy);
    return { tag: el ? el.tagName : null,
             inImage: !!(el && el.closest && el.closest('.image-hit')) };
  });
  ok(hit.inImage,
     `a click in the middle of the frame lands on the image's own node, not on the `
     + `canvas -> <${hit.tag}>`);

  /* ---- select and deselect ---- */

  const sel = await page.evaluate(async () => {
    const f = window.__card.supportFrame();
    const canvas = document.getElementById('canvas');
    const r = canvas.getBoundingClientRect();
    const at = (fx, fy) => ({ x: r.left + (fx / 1200) * r.width, y: r.top + (fy / 1500) * r.height });
    const down = (p, target) => target.dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, clientX: p.x, clientY: p.y, pointerId: 1 }));
    const up = (p, target) => target.dispatchEvent(new PointerEvent('pointerup',
      { bubbles: true, clientX: p.x, clientY: p.y, pointerId: 1 }));
    window.__card.selectSupport(false);
    await new Promise((q) => setTimeout(q, 100));
    const node = document.querySelector('.image-hit');
    const mid = at(f.x0 + f.w / 2, f.y0 + f.h / 2);
    down(mid, node);
    up(mid, node);
    await new Promise((q) => setTimeout(q, 150));
    const after = window.__card.supportSelected();
    const cls = document.querySelector('.image-hit').getAttribute('class');
    const handles = document.querySelectorAll('.image-hit.is-photo .image-handle').length;
    // click away
    down(at(20, 20), document.body);
    await new Promise((q) => setTimeout(q, 150));
    return { after, cls, handles, off: window.__card.supportSelected() };
  });
  ok(sel.after && /is-sel/.test(sel.cls),
     `clicking the image selects it -> class "${sel.cls}"`);
  ok(sel.handles === 4, `with four corner handles -> ${sel.handles}`);
  ok(sel.off === false, 'and clicking away finishes editing');

  /* ---- resize keeps the ratio, and is refused into the type ---- */

  const resized = await page.evaluate(async () => {
    // A fresh frame at its default size, so there is room to shrink into.
    await window.T.put('square', 900, 900);
    window.__card.selectSupport(true);
    const before = window.__card.supportFrame();
    const out = [];
    for (const c of ['nw', 'ne', 'se', 'sw']) {
      const f = window.__card.resizeSupport(c, c === 'nw' || c === 'sw' ? 40 : -40,
                                            c === 'nw' || c === 'ne' ? 40 : -40).frame;
      out.push({ c, ar: +(f.w / f.h).toFixed(3), w: Math.round(f.w) });
    }
    return { before: Math.round(before.w), out };
  });
  ok(resized.out.every((r) => near(r.ar, 1, 0.005)),
     `resizing from every corner keeps the square square -> `
     + `${resized.out.map((r) => `${r.c} ${r.ar}`).join(', ')}`);
  ok(resized.out.some((r) => r.w !== resized.before),
     `and the size really changes -> ${resized.before} then ${resized.out.map((r) => r.w).join(', ')}`);

  /* ---- zoom and pan work on the photo, not the frame ---- */

  const panned = await page.evaluate(async () => {
    const before = window.__card.supportFrame();
    const p = window.__card.panSupport(60, 40);
    const after = window.__card.supportFrame();
    return { moved: before.x0 !== after.x0 || before.y0 !== after.y0, pan: p };
  });
  ok(!panned.moved && panned.pan && (panned.pan.panX !== 0 || panned.pan.panY !== 0),
     `panning moves the photograph inside the frame and not the frame -> `
     + `pan ${panned.pan.panX.toFixed(3)}, ${panned.pan.panY.toFixed(3)}`);

  /* ---- the photo is cropped, never stretched ---- */

  const aspect = await page.evaluate(async () => {
    const f = await window.T.put('square', 1200, 600);     // 2:1 in a 1:1 frame
    const g = document.getElementById('canvas').getContext('2d');
    const W = Math.round(f.w), H = Math.round(f.h);
    const d = g.getImageData(Math.round(f.x0), Math.round(f.y0), W, H);
    const mark = (x, y) => {
      const i = (y * W + x) * 4;
      return d.data[i] > 110 && d.data[i] < 180 && d.data[i + 1] > 180
          && d.data[i + 2] > 130 && d.data[i + 2] < 210;
    };
    let mw = 0;
    for (let x = 0; x < W; x++) if (mark(x, 2)) mw++;
    return { mw, quarter: Math.round(W / 4) };
  });
  ok(aspect.mw < aspect.quarter,
     `a 2:1 photograph in a 1:1 frame is cropped, not squashed: its corner mark runs `
     + `off the side -> ${aspect.mw}px of a possible ${aspect.quarter}`);

  /* ---- the lockup is never covered ---- */

  const onLogo = await page.evaluate(() => {
    window.__card.setSupportShape('vertical');
    window.__card.moveSupport(300, 1500);
    const g = document.getElementById('canvas').getContext('2d');
    const d = g.getImageData(0, 1417, 1200, 34).data;
    let photo = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 60 && d[i + 1] > 90 && d[i + 1] < 160 && d[i + 2] < 90) photo++;
    }
    return { photo, y1: Math.round(window.__card.supportFrame().y1) };
  });
  ok(onLogo.photo === 0,
     `dragged onto the lockup it stops clear of it -> ${onLogo.photo} photo pixels in the `
     + `lockup's band, frame foot at ${onLogo.y1}`);

  /* ---- quote and text cards keep their own boundaries ---- */

  for (const style of ['quote', 'text']) {
    await setStyle(style);
    await page.evaluate(() => window.__card.clearSupportImage());
    const fr = await put('square', 900, 900);
    if (fr) {
      const n = await page.evaluate((r) => window.T.inkIn(r, 2), fr);
      ok(n === 0, `${style} card: no type ink inside the frame -> ${n} pixels`);
    } else {
      ok(await page.evaluate(() => window.__card.supportHomeless() || window.__card.supportHeld()),
         `${style} card: with no room the image is held rather than placed badly`);
    }
  }

  /* ---- held when nothing fits, placed when room appears ---- */

  const held = await page.evaluate(async () => {
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 450));
    await window.T.put('horizontal', 1200, 900);
    const a = { placed: window.__card.supportPlaced(),
                note: document.getElementById('sizeNote').textContent.trim() };
    const st = window.__card.getState();
    st.text = { ...st.text, body: '<div>One short line of body copy.</div>' };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 600));
    return { a, b: { placed: window.__card.supportPlaced(),
                     note: document.getElementById('sizeNote').textContent.trim() } };
  });
  ok(held.a.placed === false && words(held.a.note) === TOO_LONG,
     `a Text card with no room holds the photograph and says so -> "${words(held.a.note)}"`);
  ok(held.b.placed === true && held.b.note === '',
     'and places it by itself the moment the copy is shortened');

  /* ---- the Text card: a block IN the copy, not a float over it ---- */

  // Three short paragraphs under a headline, so every boundary the brief
  // names is reachable: above the body, between two paragraphs, below the
  // last. A square at 600 leaves the card room for all four.
  const BODY3 = '<div>First paragraph of the body copy.</div>'
              + '<div>Second paragraph, also short.</div>'
              + '<div>A third and final paragraph.</div>';

  const flowReset = (body) => page.evaluate(async (copy) => {
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 450));
    window.__card.clearSupportImage();
    const st = window.__card.getState();
    st.text = { ...st.text, textHead: 'A short headline', body: copy };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 450));
    await window.T.put('square', 900, 900);
    return { slots: window.__card.supportSlots(), at: window.__card.supportSlot(),
             frame: window.__card.supportFrame(), held: window.__card.supportHeld() };
  }, body);

  const start = await flowReset(BODY3);
  ok(start.slots && start.slots.length === 4
     && start.slots.every((y, i) => i === 0 || y > start.slots[i - 1]),
     `three paragraphs offer four boundaries, in order -> `
     + `${(start.slots || []).map((y) => Math.round(y)).join(', ')}`);
  ok(start.at === 0 && !!start.frame && !start.held,
     'a new photograph lands above the body copy -> the lead image');

  // Every insertion point in turn. The claim is not just that the frame
  // moves: it is that the COPY divides around it -- no ink inside the frame,
  // and the paragraphs that belong above it are above it.
  const atEvery = await page.evaluate(async () => {
    const out = [];
    for (const k of [0, 1, 2, 3]) {
      const d = window.__card.dropSupportAt(k);
      await new Promise((r) => setTimeout(r, 250));
      const f = window.__card.supportFrame();
      out.push({ k, at: d.at, moved: d.moved, y: Math.round(f.y0),
                 ink: window.T.inkIn(f, 2),
                 // Body ink is everything below the headline's own band.
                 above: window.T.inkRows(260, f.y0), below: window.T.inkRows(f.y1, 1317) });
    }
    return out;
  });
  ok(atEvery.every((r) => r.moved && r.at === r.k),
     `the picture takes every boundary it is dropped on -> ${atEvery.map((r) => r.at).join(', ')}`);
  ok(atEvery.every((r) => r.ink === 0),
     `with no type ink inside the frame at any of them -> `
     + `${atEvery.map((r) => r.ink).join(', ')} pixels`);
  ok(atEvery.every((r, i) => i === 0 || r.y > atEvery[i - 1].y),
     `and it sits lower in the copy at each one -> y ${atEvery.map((r) => r.y).join(', ')}`);
  ok(atEvery[0].above === 0 && atEvery[0].below > 0
     && atEvery[1].above > 0 && atEvery[1].below > 0
     && atEvery[2].above > 0 && atEvery[2].below > 0
     && atEvery[3].above > 0 && atEvery[3].below === 0,
     `the copy divides around it: above the body none of it is above the frame, `
     + `between paragraphs there is copy on both sides, below the last there is none under it `
     + `-> ${atEvery.map((r) => `${r.above}/${r.below}`).join(' ')}`);

  // The invariant the one stylesheet rule exists to keep: the browser's line
  // boxes are still the canvas's, so a click lands on the glyph under it.
  const caret = await page.evaluate(async () => {
    window.__card.dropSupportAt(1);
    await new Promise((r) => setTimeout(r, 300));
    const el = document.getElementById('edBody');
    const marks = [...el.childNodes].map((n) => n.textContent.length);
    const r = document.createRange();
    // The first character of the paragraph BELOW the band.
    const node = el.childNodes[1].firstChild;
    r.setStart(node, 0); r.setEnd(node, 1);
    const box = r.getBoundingClientRect();
    const hit = document.caretRangeFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    let off = null;
    if (hit) {
      // Where that character actually is in the block, so the two can be
      // compared whatever node the hit test lands in.
      const pre = document.createRange();
      pre.setStart(el, 0); pre.setEnd(hit.startContainer, hit.startOffset);
      off = pre.toString().length;
    }
    return { marks, want: marks[0], got: off };
  });
  ok(caret.got !== null && Math.abs(caret.got - caret.want) <= 1,
     `the caret stays on the glyphs under the band -> hit offset ${caret.got} `
     + `against the character's own ${caret.want}`);

  // The real pointer path, not the scripted one: a drag on the frame itself,
  // the guide that says where it will land, and the boundary it takes on
  // release.
  const pointer = await (async () => {
    const r = await page.evaluate(() => {
      const f = window.__card.supportFrame();
      const c = document.getElementById('canvas').getBoundingClientRect();
      const slots = window.__card.supportSlots();
      return { cx: c.left + ((f.x0 + f.w / 2) / 1200) * c.width,
               cy: c.top + ((f.y0 + f.h / 2) / 1500) * c.height,
               x: c.left + c.width / 2,
               lastY: c.top + (slots[slots.length - 1] / 1500) * c.height,
               last: Math.round(slots[slots.length - 1]), n: slots.length,
               at: window.__card.supportSlot() };
    });
    await page.mouse.move(r.cx, r.cy);
    await page.mouse.down();
    await page.mouse.move(r.x, r.lastY, { steps: 8 });
    const live = await page.evaluate(() => {
      const g = document.querySelector('.flow-guide');
      return { guide: !!g, y: g ? Math.round(+g.getAttribute('y1')) : null,
               cls: document.querySelector('.image-hit').getAttribute('class') };
    });
    await page.mouse.up();
    await page.waitForTimeout(400);
    return { r, live, after: await page.evaluate(() => ({
      at: window.__card.supportSlot(),
      guide: !!document.querySelector('.flow-guide'),
      frame: !!window.__card.supportFrame() })) };
  })();
  ok(pointer.live.guide && pointer.live.y === pointer.r.last
     && /is-flow/.test(pointer.live.cls),
     `a drag on the picture draws a guide on the boundary it will land on `
     + `-> y ${pointer.live.y}`);
  ok(pointer.after.at === pointer.r.n - 1 && pointer.after.frame
     && !pointer.after.guide,
     `and on release it takes that boundary, with the guide gone `
     + `-> from ${pointer.r.at} to ${pointer.after.at}`);

  // The overlay's own box covers the band -- it has to, or the clickable
  // area would end short of the copy -- so this is the case where the
  // picture could be trapped behind the text layer. It is not: the hit node
  // is in the bubble layer, which is declared above the editables.
  const underCopy = await page.evaluate(async () => {
    // Between two paragraphs, which is where the overlay's box reaches over
    // the band at all.
    window.__card.dropSupportAt(1);
    await new Promise((r) => setTimeout(r, 300));
    const f = window.__card.supportFrame();
    const c = document.getElementById('canvas').getBoundingClientRect();
    const el = document.elementFromPoint(
      c.left + ((f.x0 + f.w / 2) / 1200) * c.width,
      c.top + ((f.y0 + f.h / 2) / 1500) * c.height);
    const box = document.getElementById('edBody').getBoundingClientRect();
    return { tag: el ? el.tagName.toLowerCase() : null,
             cls: el ? el.getAttribute('class') : null,
             // The editable really does reach over the frame's middle.
             overlaps: box.top < c.top + ((f.y0 + f.h / 2) / 1500) * c.height
                    && box.bottom > c.top + ((f.y0 + f.h / 2) / 1500) * c.height };
  });
  ok(underCopy.tag === 'rect' && /image-hit-rect/.test(underCopy.cls || '')
     && underCopy.overlaps,
     `on a text card the picture is clicked, not the copy over it -> `
     + `<${underCopy.tag} class="${underCopy.cls}">`);

  // A move keeps the crop: the frame is a new place in the copy, not a new
  // photograph.
  const kept = await page.evaluate(async () => {
    window.__card.dropSupportAt(0);
    await new Promise((r) => setTimeout(r, 200));
    window.__card.panSupport(50, 30);
    const a = window.__card.supportState();
    window.__card.dropSupportAt(2);
    await new Promise((r) => setTimeout(r, 250));
    const b = window.__card.supportState();
    return { a, b };
  });
  ok(kept.a.panX === kept.b.panX && kept.a.panY === kept.b.panY
     && kept.a.shape === kept.b.shape && near(kept.a.w, kept.b.w, 0.01)
     && kept.a.scaleMultiplier === kept.b.scaleMultiplier,
     `the crop, the zoom and the shape survive the move -> pan ${kept.b.panX.toFixed(3)}, `
     + `${kept.b.shape} ${Math.round(kept.b.w)}`);

  /* ---- what happens when it will not fit ---- */

  // A boundary the copy leaves no room for, FOUND rather than hard-coded: the
  // frame is stepped down 10px at a time until it fits above the body but not
  // between two paragraphs, where the band stands in for a 27px gap rather
  // than the headline's own 120. Measured at the body's floor the two cost
  // the frame plus 47 and the frame plus 72, so the window is 25px wide and
  // two or three steps land in it -- but it is searched for rather than
  // written down, so the case survives a change in any of those numbers.
  const refused = await page.evaluate(async (para) => {
    const tick = () => new Promise((r) => setTimeout(r, 160));
    const st = window.__card.getState();
    st.text = { ...st.text, textHead: 'A short headline',
                body: `<div>${para}</div><div>${para}</div>` };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 400));
    const el = document.getElementById('edBody');
    for (let k = 0; k < 40; k++) {
      window.__card.dropSupportAt(0);
      await tick();
      if (window.__card.supportFrame()) {
        const before = el.innerHTML;
        const w = Math.round(window.__card.supportState().w);
        const d = window.__card.dropSupportAt(1);
        await tick();
        if (!d.moved) {
          return { w, at: d.at, frame: !!window.__card.supportFrame(), before,
                   body: el.innerHTML, paras: el.children.length,
                   note: document.getElementById('sizeNote').textContent,
                   size: window.__card.layout().bodySize };
        }
      }
      window.__card.resizeSupport('se', -10, -10);
      await tick();
    }
    return null;
  }, 'A paragraph of body copy that runs to about three lines of the card, '
   + 'which is enough to leave a picture only one boundary it can sit on. '
   + 'And one more line of it to be sure.');
  ok(!!refused,
     `a boundary with no room for the band exists and is found -> `
     + `${refused ? `at a ${refused.w}px frame` : 'not found'}`);
  ok(refused && refused.at === 0 && refused.frame,
     `a move that will not fit gives the previous boundary back rather than losing it `
     + `-> still at ${refused && refused.at}, still drawn`);
  ok(refused && words(refused.note) === TOO_LONG,
     `and says exactly why -> "${refused && words(refused.note)}"`);
  ok(refused && refused.body === refused.before && refused.paras === 2,
     `with every character of the copy untouched and both paragraphs still there`);
  ok(refused && refused.size >= 52,
     `and the body no smaller than its floor -> ${refused && refused.size}px`);

  // The whole refusal, on a card carrying the template copy: nothing is
  // placed, nothing is shrunk past the floor, nothing reaches the lockup.
  const full = await page.evaluate(async () => {
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 450));
    const st0 = window.__card.getState();
    await window.T.put('horizontal', 1200, 900);
    await new Promise((r) => setTimeout(r, 300));
    const g = document.getElementById('canvas').getContext('2d');
    const d = g.getImageData(0, 1317, 1200, 183).data;
    let photo = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 60 && d[i + 1] > 90 && d[i + 1] < 160 && d[i + 2] < 90) photo++;
    }
    const l = window.__card.layout();
    return { held: window.__card.supportHeld(), frame: window.__card.supportFrame(),
             note: document.getElementById('sizeNote').textContent,
             body: document.getElementById('edBody').innerHTML === st0.text.body,
             paras: document.getElementById('edBody').children.length,
             head: l.size, bodySize: l.bodySize, clipped: !!l.hidden, photo };
  });
  ok(full.held && full.frame === null,
     'a card with no room for a picture does not place one');
  ok(words(full.note) === TOO_LONG, `and the message is the brief's -> "${words(full.note)}"`);
  ok(full.body && full.paras >= 2,
     `with the copy intact, every paragraph of it -> ${full.paras} paragraphs`);
  ok(full.head >= 85 && full.bodySize >= 52 && !full.clipped,
     `nothing shrunk past the floor and nothing clipped -> headline ${full.head}, `
     + `body ${full.bodySize}`);
  ok(full.photo === 0, `and not a pixel of it in the lockup's zone -> ${full.photo}`);

  // The sizing cascade still runs first: copy that fits only once the body
  // has stepped down takes the picture at the smaller size rather than
  // refusing it.
  const squeezed = await page.evaluate(async () => {
    const out = [];
    for (const n of [3, 4, 5, 6]) {
      const st = window.__card.getState();
      st.text = { ...st.text, textHead: 'A short headline',
        body: new Array(n).fill('<div>A paragraph of body copy that runs to about a line.</div>').join('') };
      window.__card.setState(st);
      await new Promise((r) => setTimeout(r, 350));
      if (!window.__card.supportState()) {
        await window.T.put('square', 900, 900);
        // A 450 frame, so there is a band of copy either side of the point
        // where the body has to step down -- the case this is about.
        window.__card.resizeSupport('se', -150, -150);
        await new Promise((r) => setTimeout(r, 200));
      }
      window.__card.dropSupportAt(0);
      await new Promise((r) => setTimeout(r, 250));
      const l = window.__card.layout();
      out.push({ n, body: l.bodySize, head: l.size, placed: !!window.__card.supportFrame() });
    }
    return out;
  });
  ok(squeezed.some((r) => r.placed && r.body < 65),
     `copy that fits only at a smaller body size keeps the picture -> `
     + squeezed.map((r) => `${r.n}:${r.body}${r.placed ? '' : ' held'}`).join(' '));
  ok(squeezed.every((r) => r.body >= 52 && r.head >= 85),
     'and never below the approved minimum');

  /* ---- each card keeps its own, and the export matches ---- */

  const perCard = await page.evaluate(async () => {
    const mine = window.__card.supportState();
    window.__carousel.addCard();
    await new Promise((r) => setTimeout(r, 450));
    const fresh = window.__card.supportState();
    window.__carousel.select(window.__carousel.count() - 2);
    await new Promise((r) => setTimeout(r, 500));
    return { mine: !!mine, fresh: !!fresh, back: !!window.__card.supportState() };
  });
  ok(perCard.fresh === false && perCard.back === perCard.mine,
     'each card keeps its own image through a switch in the rail');

  const exported = await page.evaluate(async () => {
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d')
      .getImageData(0, 0, 1200, 1500).data;
    const b = c.getContext('2d').getImageData(0, 0, 1200, 1500).data;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4 * 97) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    return worst;
  });
  ok(exported <= 6, `the exported JPG is the preview -> worst sample ${exported} levels apart`);

  /* ---- the control a PERSON uses, on every style that has one ---- */

  // The gap that let a headline-only control ship: every check above drives
  // the engine directly, so none of them ever asked whether the Image group
  // is on screen or whether its file input does anything. This one clicks
  // nothing but the real input, on each working style in turn.
  const reachable = [];
  for (const style of ['headline', 'quote', 'text']) {
    await setStyle(style);
    await page.evaluate(() => window.__card.clearSupportImage());
    // THE GROUP IS ON THE ELEMENTS TAB. The panel shows one tab at a time
    // now, so it has to be opened before the box can be measured -- the
    // control is still OFFERED on every style, which is what this is about.
    await page.evaluate(() => (window.__inspector
      ? window.__inspector.reveal('#imageGroup') : null));
    await page.waitForTimeout(150);
    const box = await page.evaluate(() => {
      const g = document.getElementById('imageGroup');
      const r = g.getBoundingClientRect();
      return { shown: !!g.offsetParent, w: Math.round(r.width), h: Math.round(r.height),
               label: document.getElementById('imagePick').textContent.trim() };
    });
    await page.setInputFiles('#imageFile', {
      name: 'support.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await page.waitForTimeout(600);
    reachable.push({ style, box, ...await page.evaluate(() => ({
      took: !!window.__card.supportState(),
      drawn: !!window.__card.supportFrame(),
      held: window.__card.supportHeld() || window.__card.supportHomeless(),
      label: document.getElementById('imagePick').textContent.trim(),
      opts: !document.getElementById('imageOpts').hidden,
    })) });
  }
  ok(reachable.every((r) => r.box.shown && r.box.w > 0 && r.box.h > 0
                         && r.box.label === 'Add image'),
     `the Image control is on screen on every style -> `
     + reachable.map((r) => `${r.style} ${r.box.w}x${r.box.h}`).join(', '));
  ok(reachable.every((r) => r.took && (r.drawn || r.held)),
     `and a photograph chosen through its own file input lands on the card -> `
     + reachable.map((r) => `${r.style} ${r.drawn ? 'placed' : 'held'}`).join(', '));
  ok(reachable.every((r) => r.label === 'Replace' && r.opts),
     'with the shape and zoom controls open and the button offering to replace it');

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
