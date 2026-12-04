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
    const handles = document.querySelectorAll('.image-handle').length;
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
                                            c === 'nw' || c === 'ne' ? 40 : -40);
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
      ok(await page.evaluate(() => window.__card.supportHomeless()),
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
  ok(held.a.placed === false && /No room/.test(held.a.note),
     `a Text card with no room holds the photograph and says so -> "${held.a.note}"`);
  ok(held.b.placed === true && held.b.note === '',
     'and places it by itself the moment the copy is shortened');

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

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
