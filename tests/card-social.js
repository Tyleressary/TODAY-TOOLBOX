// The SOCIAL COMMENT: a screenshot of an audience reaction, in a frame
// whose aspect is the FILE's rather than one of the photographic presets.
//
// The claims worth proving are the ones that make it a different tool from
// the inset image: the whole screenshot is visible by default and is never
// cropped to fit a preset, the height follows the width, the frame is a
// movable design element with the same guard rails as everything else on
// the card, and the text inside it survives the export.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;
const words = (s) => String(s).replace(/^⚠\s*/, '').trim();

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card, { timeout: 20000 });
  await page.waitForTimeout(600);

  // A stand-in for a phone screenshot: a light card with a dark rule of
  // "text" every so often, plus a marker in each corner so the suite can
  // tell whether the whole thing is on the canvas or only part of it.
  await page.evaluate(() => {
    window.S = {
      shot: async (w, h, lines) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const q = c.getContext('2d');
        q.fillStyle = '#f2f3f5'; q.fillRect(0, 0, w, h);
        q.fillStyle = '#1b2733';
        // "body text": 42px rules, the size iOS captures 14pt at on a 3x
        // screen, so the export check is measuring something real.
        for (let i = 0; i < (lines || 4); i++) {
          q.fillRect(Math.round(w * 0.08), Math.round(h * 0.1) + i * 90, Math.round(w * 0.7), 42);
        }
        // corner markers, in a colour nothing else on the card uses
        q.fillStyle = '#ff00d4';
        const m = 36;
        q.fillRect(0, 0, m, m); q.fillRect(w - m, 0, m, m);
        q.fillRect(0, h - m, m, m); q.fillRect(w - m, h - m, m, m);
        const img = new Image();
        await new Promise((r) => { img.onload = r; img.src = c.toDataURL('image/png'); });
        return img;
      },
      // How many of the four markers are on the canvas: 4 means the whole
      // screenshot is shown.
      corners: (f) => {
        const g = document.getElementById('canvas').getContext('2d');
        const pts = [[f.x0 + 6, f.y0 + 6], [f.x1 - 6, f.y0 + 6],
                     [f.x0 + 6, f.y1 - 6], [f.x1 - 6, f.y1 - 6]];
        let n = 0;
        for (const [x, y] of pts) {
          const d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data;
          if (d[0] > 200 && d[1] < 80 && d[2] > 160) n++;
        }
        return n;
      },
      put: async (w, h, lines) => {
        const img = await window.S.shot(w, h, lines);
        window.__card.clearSupportImage('social');
        window.__card.setSupportImage(img, null, 'social');
        await new Promise((r) => setTimeout(r, 400));
        return { frame: window.__card.supportFrame('social'),
                 state: window.__card.supportState('social'),
                 note: document.getElementById('sizeNote').textContent };
      },
    };
  });

  const put = (w, h, lines) => page.evaluate(
    ({ w, h, lines }) => window.S.put(w, h, lines), { w, h, lines });

  /* ---- the shapes real screenshots come in ---- */

  // A very short Instagram comment, a long Facebook one, an X post of
  // several paragraphs, and something with an unusual ratio.
  const SHOTS = {
    'a short Instagram comment': [1080, 420, 2],
    'a long Facebook comment': [1080, 1350, 12],
    'an X post of several paragraphs': [1200, 1600, 14],
    'an unusual ratio': [1600, 500, 3],
  };
  const shapes = [];
  for (const [name, [w, h, lines]] of Object.entries(SHOTS)) {
    const r = await put(w, h, lines);
    shapes.push({ name, w, h, r });
  }
  ok(shapes.every((s) => s.r.frame),
     `every shape of screenshot finds a place on the card -> `
     + shapes.map((s) => (s.r.frame ? `${Math.round(s.r.frame.w)}x${Math.round(s.r.frame.h)}` : 'HELD')).join(', '));
  ok(shapes.every((s) => near(s.r.frame.w / s.r.frame.h, s.w / s.h, 0.01)),
     `the frame takes the FILE's proportions, never a preset -> `
     + shapes.map((s) => `${(s.r.frame.w / s.r.frame.h).toFixed(2)} for ${(s.w / s.h).toFixed(2)}`).join(', '));
  ok(shapes.every((s) => s.r.frame.h > 0 && near(s.r.frame.h, s.r.frame.w / (s.w / s.h), 1)),
     'and the height is derived from the width, which is what lets a short comment be compact');
  const heights = shapes.map((s) => Math.round(s.r.frame.h));
  ok(Math.max(...heights) > Math.min(...heights) * 2,
     `a long comment really does take more of the card than a short one -> `
     + `${Math.min(...heights)} against ${Math.max(...heights)}`);

  /* ---- the whole screenshot is visible ---- */

  const whole = await page.evaluate(() => {
    const f = window.__card.supportFrame('social');
    return { corners: window.S.corners(f), zoom: window.__card.supportState('social').scaleMultiplier };
  });
  ok(whole.corners === 4 && whole.zoom === 1,
     `all four corners of the screenshot are on the card, so nothing is cropped `
     + `-> ${whole.corners} of 4 at zoom ${whole.zoom}`);

  /* ---- width is the control, height follows ---- */

  const sized = await page.evaluate(async () => {
    const out = [];
    for (const w of [1000, 860, 700]) {
      window.__card.setSocialWidth(w);
      await new Promise((r) => setTimeout(r, 200));
      const f = window.__card.supportFrame('social');
      if (f) out.push({ want: w, w: Math.round(f.w), h: Math.round(f.h),
                        ar: +(f.w / f.h).toFixed(3), corners: window.S.corners(f) });
    }
    // and back to where it started
    window.__card.resetSocial();
    await new Promise((r) => setTimeout(r, 250));
    const f = window.__card.supportFrame('social');
    return { out, reset: f ? { w: Math.round(f.w), corners: window.S.corners(f) } : null };
  });
  ok(sized.out.length === 3 && sized.out.every((r) => near(r.w, r.want, 1)),
     `Width sets the width -> ${sized.out.map((r) => r.w).join(', ')}`);
  ok(sized.out.every((r, i) => i === 0 || r.ar === sized.out[0].ar)
     && sized.out.every((r) => r.corners === 4),
     `and the height follows it without ever cropping -> ratio ${sized.out[0].ar} throughout`);
  ok(sized.reset && sized.reset.w === 1000 && sized.reset.corners === 4,
     `Reset puts it back to the screenshot's own proportions at full width -> ${sized.reset.w}px`);

  /* ---- it is a movable design element ---- */

  const moved = await page.evaluate(async () => {
    // With the headline at the top there is room below it; on the default
    // bottom-placed card the only room is above, so a drag down would
    // correctly come back.
    window.__card.setAlign(null, 'top');
    await new Promise((r) => setTimeout(r, 300));
    const before = window.__card.supportFrame('social');
    const down = window.__card.moveSupport(0, 1400, 'social');
    await new Promise((r) => setTimeout(r, 200));
    const after = window.__card.supportFrame('social');
    // the type, the lockup and the card's own margins
    const ink = window.T_ink ? 0 : (() => {
      const g = document.getElementById('canvas').getContext('2d');
      const d = g.getImageData(Math.round(after.x0) + 2, Math.round(after.y0) + 2,
                               Math.round(after.w) - 4, Math.round(after.h) - 4).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++;   // white type
      }
      return n;
    })();
    window.__card.setAlign(null, 'original');
    return { beforeY: Math.round(before.y0), afterY: Math.round(after.y0),
             x0: Math.round(after.x0), x1: Math.round(after.x1),
             y1: Math.round(after.y1), blocked: down ? down.blocked : null,
             logoTop: Math.round(window.__card.logoRect().y0), ink };
  });
  ok(moved.afterY > moved.beforeY,
     `dragged down the card it moves -> y ${moved.beforeY} to ${moved.afterY}`);
  ok(moved.x0 >= 59.5 && moved.x1 <= 1140.5 && moved.y1 <= 1440.5,
     `and stays inside the card's safe margins -> x ${moved.x0}..${moved.x1}, foot ${moved.y1}`);
  ok(moved.y1 <= moved.logoTop,
     `never reaching the lockup -> foot ${moved.y1} against the lockup at ${moved.logoTop}`);

  /* ---- the two pictures on one card ---- */

  const pair = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
    const q = c.getContext('2d'); q.fillStyle = '#1d7f3f'; q.fillRect(0, 0, 1200, 900);
    const photo = new Image();
    await new Promise((r) => { photo.onload = r; photo.src = c.toDataURL('image/png'); });
    window.__card.clearSupportImage('social');
    window.__card.clearSupportImage('photo');
    await window.S.put(1080, 420, 2);
    window.__card.setSupportImage(photo, 'square');
    await new Promise((r) => setTimeout(r, 400));
    window.__card.resizeSupport('se', -260, -260);
    await new Promise((r) => setTimeout(r, 250));
    const a = window.__card.supportFrame('photo');
    const b = window.__card.supportFrame('social');
    const clear = !a || !b
      || a.x1 <= b.x0 - 40 || a.x0 >= b.x1 + 40
      || a.y1 <= b.y0 - 40 || a.y0 >= b.y1 + 40;
    return { both: !!(a && b), clear,
             photo: a && { w: Math.round(a.w), y: Math.round(a.y0) },
             social: b && { w: Math.round(b.w), y: Math.round(b.y0) } };
  });
  ok(pair.both, `a card carries a photograph and a screenshot at once `
     + `-> ${JSON.stringify(pair.photo)} and ${JSON.stringify(pair.social)}`);
  ok(pair.clear, 'and they keep the same clearance off each other as off the type');

  /* ---- one too large to fit ---- */

  const huge = await page.evaluate(async () => {
    window.__card.clearSupportImage('photo');
    const r = await window.S.put(900, 2400, 22);     // taller than the card
    return { held: !r.frame, w: Math.round(r.state.w),
             note: document.getElementById('sizeNote').textContent };
  });
  ok(huge.held, 'a screenshot too large for the card is held rather than placed');
  // 900x2400 is taller than the card at any legible width: 1380 of height
  // is 517 of width at that ratio. The legibility floor governs the
  // FITTING search; the card's own height is the one thing that overrides
  // it, because otherwise the screenshot could not be shown whole at all.
  ok(near(huge.w, 1380 * (900 / 2400), 1),
     `one taller than the card is capped by the card's height rather than fitted `
     + `-> ${huge.w}px`);
  ok(/social comment|No room/.test(words(huge.note)),
     `with a warning that names it -> "${words(huge.note)}"`);

  /* ---- the export is the preview, at the screenshot's own resolution ---- */

  const quality = await page.evaluate(async () => {
    window.__card.clearSupportImage('social');
    await window.S.put(1080, 420, 2);
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const f = window.__card.supportFrame('social');
    const a = document.getElementById('canvas').getContext('2d')
      .getImageData(Math.round(f.x0), Math.round(f.y0), Math.round(f.w), Math.round(f.h)).data;
    const b = c.getContext('2d')
      .getImageData(Math.round(f.x0), Math.round(f.y0), Math.round(f.w), Math.round(f.h)).data;
    // A letter's edge is a dark pixel beside a light one. Counting them in
    // the canvas AND in the export says whether the encoder softened the
    // text: a 4:2:0 subsample or a low quality rounds those steps off and
    // the count falls.
    let worst = 0, onScreen = 0, inFile = 0;
    for (let i = 4; i < a.length; i += 4) {
      worst = Math.max(worst, Math.abs(a[i] - b[i]));
      if (Math.abs(a[i] - a[i - 4]) > 90) onScreen++;
      if (Math.abs(b[i] - b[i - 4]) > 90) inFile++;
    }
    return { worst, onScreen, inFile, bytes: Math.round(url.length * 0.75 / 1024) };
  });
  ok(quality.worst <= 8,
     `the exported screenshot is the one on screen -> worst sample ${quality.worst} levels apart`);
  ok(quality.onScreen > 100 && quality.inFile >= quality.onScreen * 0.95,
     `with every edge of its text still crisp in the export -> ${quality.inFile} of the `
     + `canvas's ${quality.onScreen}`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
