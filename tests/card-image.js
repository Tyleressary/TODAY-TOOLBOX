// The Carousel Builder's supporting image: a photograph contained in a band
// of the card, with the type set in what is left.
//
// The claim this suite exists to prove is that the image and the copy can
// never overlap -- not because a collision test pushes them apart, but
// because the type is laid out in an area the frame is excluded from. So the
// checks scan the RENDERED CANVAS for type ink inside the frame rather than
// comparing two layout objects, which would only prove the arithmetic agrees
// with itself.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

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

  // A photograph of a known shape, built in the page: a flat colour with a
  // corner mark, so "is this photo stretched" can be answered by measuring
  // the mark rather than by trusting the frame.
  await page.evaluate(() => {
    window.T = {
      photo: (w, h) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const q = c.getContext('2d');
        // Both tones are deliberately mid-range: neither can be mistaken for
        // white or charcoal type by the ink scan below.
        q.fillStyle = '#1d7f3f'; q.fillRect(0, 0, w, h);
        q.fillStyle = '#8fd4a6'; q.fillRect(0, 0, Math.round(w / 4), Math.round(h / 4));
        return c.toDataURL('image/png');
      },
      put: async (opts, src) => {
        const img = new Image();
        await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = src; });
        const f = window.__card.setSupportImage(img, opts);
        await new Promise((r) => setTimeout(r, 250));
        return f;
      },
      // Type ink inside a rect, counted off the rendered canvas. The type is
      // white or charcoal; the test photograph is neither, so a hit is ink.
      inkIn: (r, inset) => {
        const g = document.getElementById('canvas').getContext('2d');
        const x0 = Math.round(r.x0) + (inset || 0), y0 = Math.round(r.y0) + (inset || 0);
        const w = Math.round(r.w) - 2 * (inset || 0), h = Math.round(r.h) - 2 * (inset || 0);
        if (w <= 0 || h <= 0) return 0;
        const d = g.getImageData(x0, y0, w, h).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const white = R > 235 && G > 235 && B > 235;
          const charcoal = R < 90 && G < 95 && B < 105;
          if (white || charcoal) n++;
        }
        return n;
      },
    };
  });

  const setStyle = async (s) => {
    await page.evaluate((s) => window.__carousel.setStyle(s), s);
    await page.waitForTimeout(350);
  };
  const put = (opts, w, h) => page.evaluate(
    async ({ opts, w, h }) => window.T.put(opts, window.T.photo(w, h)), { opts, w, h });
  const clear = () => page.evaluate(() => window.__card.clearSupportImage());

  /* ---- the frame sits in the card's own content box ---- */

  await setStyle('headline');
  let f = await put({ shape: 'square', band: 'top', h: 700 }, 1000, 1000);
  ok(f.x0 >= geom.IMAGE_EDGE - 0.5 && f.x1 <= 1200 - geom.IMAGE_EDGE + 0.5
     && f.y0 >= geom.IMAGE_EDGE - 0.5,
     `the frame keeps the card's own 100px inset -> x ${f.x0}..${f.x1}, y0 ${f.y0}`);
  ok(near(f.x0 + f.w / 2, 600, 0.5),
     `and is centred across the card by default, as every reference is -> centre `
     + `${f.x0 + f.w / 2}`);
  ok(f.w === f.h, `a square frame is 1:1 -> ${f.w}x${f.h}`);

  /* ---- the type vacates the band, measured off the canvas ---- */

  // Long copy, so the headline really does want the room the image took.
  await page.evaluate(() => {
    const el = document.getElementById('edHeadline');
    el.textContent = 'A Long Headline That Would Happily Fill This Card If Nothing Stopped It';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(450);
  let ink = await page.evaluate((r) => window.T.inkIn(r, 2), f);
  ok(ink === 0,
     `no type ink falls inside a top frame on a headline card, scanned off the `
     + `canvas -> ${ink} pixels`);

  f = await put({ shape: 'rect', band: 'bottom', h: 520 }, 1200, 800);
  ink = await page.evaluate((r) => window.T.inkIn(r, 2), f);
  ok(ink === 0,
     `nor inside a bottom frame, where the whole stack had to move up -> ${ink} pixels`);
  ok(near(f.y1, 1417 - geom.IMAGE_GAP, 2),
     `and a bottom frame stops clear of the lockup -> its foot at ${f.y1}, the `
     + `lockup's top at 1417`);

  /* ---- and on the other two layouts ---- */

  for (const style of ['quote', 'text']) {
    await setStyle(style);
    for (const band of ['top', 'bottom']) {
      const fr = await put({ shape: 'rect', band, h: 460 }, 1200, 900);
      const n = await page.evaluate((r) => window.T.inkIn(r, 2), fr);
      ok(n === 0, `${style} card, ${band} frame: no type ink inside it -> ${n} pixels`);
    }
    await clear();
  }

  /* ---- the lockup is never covered ---- */

  await setStyle('headline');
  f = await put({ shape: 'rect', band: 'bottom', h: 900 }, 1200, 600);
  const logoClear = await page.evaluate((r) => {
    const g = document.getElementById('canvas').getContext('2d');
    // the lockup's own band, 1417..1451 on this card
    const d = g.getImageData(0, 1417, 1200, 34).data;
    let photo = 0;
    for (let i = 0; i < d.length; i += 4) {
      // the test photograph's green, which must not reach down here
      if (d[i] < 60 && d[i + 1] > 90 && d[i + 1] < 160 && d[i + 2] < 90) photo++;
    }
    return { photo, frameFoot: r.y1 };
  }, f);
  ok(logoClear.photo === 0,
     `even at its largest a frame never reaches the lockup -> ${logoClear.photo} photo `
     + `pixels in the lockup's band, frame foot at ${Math.round(logoClear.frameFoot)}`);

  /* ---- dragging is held inside the safe area ---- */

  const dragged = await page.evaluate(() => {
    const out = [];
    for (const dx of [-4000, 4000]) out.push(window.__card.dragSupport(dx));
    return out;
  });
  ok(dragged.every((d) => d.x0 >= geom.IMAGE_EDGE - 0.5 && d.x1 <= 1200 - geom.IMAGE_EDGE + 0.5),
     `dragged far past either edge, the whole frame stays inside the margins -> `
     + `${dragged.map((d) => `${Math.round(d.x0)}..${Math.round(d.x1)}`).join(' and ')}`);

  /* ---- the photograph inside is never stretched ---- */

  const aspect = await page.evaluate(async () => {
    // A rectangular frame keeps the PHOTOGRAPH's own aspect, which is what
    // the references do -- their three top photos are 1.33, 0.84 and 1.00,
    // each its own picture's shape. So a 2:1 photograph gets a 2:1 frame and
    // fills it exactly, and its corner mark -- a quarter of the source in
    // each direction -- must still measure a quarter in each direction. A
    // stretch would show up as one of the two being wrong.
    const f = await window.T.put({ shape: 'rect', band: 'top', h: 400 },
                                 window.T.photo(1200, 600));
    const g = document.getElementById('canvas').getContext('2d');
    const W = Math.round(f.w), H = Math.round(f.h);
    const d = g.getImageData(Math.round(f.x0), Math.round(f.y0), W, H);
    const mark = (x, y) => {
      const i = (y * W + x) * 4;
      return d.data[i] > 110 && d.data[i] < 180
          && d.data[i + 1] > 180 && d.data[i + 2] > 130 && d.data[i + 2] < 210;
    };
    let mw = 0, mh = 0;
    for (let x = 0; x < W; x++) if (mark(x, 2)) mw++;
    for (let y = 0; y < H; y++) if (mark(2, y)) mh++;
    return { mw, mh, w: W, h: H, ar: +(W / H).toFixed(2) };
  });
  ok(near(aspect.ar, 2, 0.05),
     `a rectangular frame takes the photograph's own aspect -> ${aspect.w}x${aspect.h}, `
     + `${aspect.ar}:1 for a 2:1 picture`);
  ok(near(aspect.mw, aspect.w / 4, 3) && near(aspect.mh, aspect.h / 4, 3),
     `and the picture is drawn in it unstretched: its corner mark is still a quarter `
     + `in each direction -> ${aspect.mw}/${Math.round(aspect.w / 4)} across, `
     + `${aspect.mh}/${Math.round(aspect.h / 4)} down`);

  // and in a frame of a DIFFERENT aspect it is cropped rather than squashed
  const cropped = await page.evaluate(async () => {
    const f = await window.T.put({ shape: 'square', band: 'top', h: 600 },
                                 window.T.photo(1200, 600));
    const g = document.getElementById('canvas').getContext('2d');
    const W = Math.round(f.w), H = Math.round(f.h);
    const d = g.getImageData(Math.round(f.x0), Math.round(f.y0), W, H);
    const mark = (x, y) => {
      const i = (y * W + x) * 4;
      return d.data[i] > 110 && d.data[i] < 180
          && d.data[i + 1] > 180 && d.data[i + 2] > 130 && d.data[i + 2] < 210;
    };
    let mh = 0;
    for (let y = 0; y < H; y++) if (mark(2, y)) mh++;
    let mw = 0;
    for (let x = 0; x < W; x++) if (mark(x, 2)) mw++;
    return { mw, mh, w: W, h: H };
  });
  ok(cropped.w === cropped.h && cropped.mw < cropped.w / 4,
     `a 2:1 photograph in a 1:1 frame is CROPPED, not squashed: the corner mark runs `
     + `off the side rather than being squeezed into a quarter -> ${cropped.mw}px of a `
     + `possible ${Math.round(cropped.w / 4)}`);

  /* ---- shapes ---- */

  const circle = await page.evaluate(async () => {
    const f = await window.T.put({ shape: 'circle', band: 'bottom', h: 430 },
                                 window.T.photo(900, 900));
    const g = document.getElementById('canvas').getContext('2d');
    const cx = Math.round(f.x0 + f.w / 2), cy = Math.round(f.y0 + f.h / 2);
    const r = Math.round(f.w / 2);
    const at = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
    return { w: f.w, h: f.h, centre: at(cx, cy),
             // just outside the disc, on its diagonal, must be the card not the photo
             corner: at(cx + Math.round(r * 0.72), cy + Math.round(r * 0.72)) };
  });
  ok(circle.w === circle.h, `a circular frame is 1:1 -> ${circle.w}x${circle.h}`);
  ok(circle.centre[1] > 90 && circle.centre[0] < 90,
     `with the photograph inside it -> rgb(${circle.centre})`);
  ok(!(circle.corner[1] > 90 && circle.corner[0] < 90),
     `and clipped to the disc, so its corners are not painted -> rgb(${circle.corner})`);

  /* ---- each card keeps its own ---- */

  const perCard = await page.evaluate(async () => {
    window.__carousel.addCard();
    await new Promise((r) => setTimeout(r, 400));
    const mine = window.__card.supportState();
    window.__carousel.addCard();
    await new Promise((r) => setTimeout(r, 400));
    const fresh = window.__card.supportState();
    window.__carousel.select(window.__carousel.count() - 2);
    await new Promise((r) => setTimeout(r, 450));
    return { mine: !!mine, fresh: !!fresh, back: !!window.__card.supportState() };
  });
  ok(perCard.fresh === false,
     'a new card starts with no supporting image rather than inheriting one');
  ok(perCard.back === perCard.mine,
     `and each card keeps its own through a switch in the rail -> `
     + `${perCard.back ? 'came back' : 'lost'}`);

  /* ---- copy the image squeezes out is reported, never cut silently ---- */

  const squeezed = await page.evaluate(async () => {
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 400));
    const before = document.getElementById('sizeNote').textContent.trim();
    await window.T.put({ shape: 'circle', band: 'bottom', h: 430, align: 'right' },
                       window.T.photo(900, 900));
    const l = window.__card.layout();
    const after = document.getElementById('sizeNote').textContent.trim();
    window.__card.clearSupportImage();
    await new Promise((r) => setTimeout(r, 350));
    return { before, after, hidden: l.hidden || null,
             cleared: document.getElementById('sizeNote').textContent.trim() };
  });
  ok(squeezed.before === '' && /Shorten text/.test(squeezed.after),
     `copy the image squeezes out of the card is reported rather than cut silently -> `
     + `${JSON.stringify(squeezed.hidden)}, note "${squeezed.after}"`);
  ok(squeezed.cleared === '',
     'and the warning clears when the image is removed again');

  /* ---- the export is the preview ---- */

  const exported = await page.evaluate(async () => {
    await window.T.put({ shape: 'rect', band: 'top', h: 520 }, window.T.photo(1200, 800));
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
  ok(exported <= 6,
     `the exported JPG carries the image, not just the preview -> worst sample `
     + `${exported} levels apart`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
