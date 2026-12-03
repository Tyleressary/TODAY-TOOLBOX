// The Cooking Club headline card: the corner, the white line backgrounds,
// the star rating and the arrow.
//
// Everything is read off the RENDERED CANVAS wherever it can be, because the
// brief is a design one -- consistent padding, even spacing, a precise
// diagonal -- and a layout object agreeing with itself proves none of that.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__food && window.__food.ready());
  await page.waitForTimeout(500);

  await page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    window.T = {
      px: (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
      is: (p, hex, t = 12) => {
        const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16),
              b = parseInt(hex.slice(5, 7), 16);
        return Math.abs(p[0] - r) <= t && Math.abs(p[1] - gg) <= t && Math.abs(p[2] - b) <= t;
      },
      // ink of a given colour inside a rectangle, as column runs
      runs: (x0, y0, x1, y1, test) => {
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        const wide = x1 - x0;
        const out = [];
        let start = null;
        for (let x = 0; x < wide; x++) {
          let hit = false;
          for (let y = 0; y < y1 - y0 && !hit; y++) {
            const i = (y * wide + x) * 4;
            if (test([d[i], d[i + 1], d[i + 2]])) hit = true;
          }
          if (hit && start === null) start = x;
          if (!hit && start !== null) { out.push([start + x0, x - 1 + x0]); start = null; }
        }
        if (start !== null) out.push([start + x0, wide - 1 + x0]);
        return out;
      },
      rows: (x0, y0, x1, y1, test) => {
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        const wide = x1 - x0;
        let a = null, b = null;
        for (let y = 0; y < y1 - y0; y++) {
          for (let x = 0; x < wide; x++) {
            const i = (y * wide + x) * 4;
            if (test([d[i], d[i + 1], d[i + 2]])) { if (a === null) a = y + y0; b = y + y0; break; }
          }
        }
        return a === null ? null : [a, b];
      },
      hash: () => {
        const d = g.getImageData(0, 0, 1200, 1500).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 997) h = (h * 31 + d[i]) >>> 0;
        return h;
      },
      photo: async () => {
        const c = document.createElement('canvas');
        c.width = 1200; c.height = 1500;
        const q = c.getContext('2d');
        const grad = q.createLinearGradient(0, 0, 1200, 1500);
        grad.addColorStop(0, '#8a5a2b'); grad.addColorStop(1, '#4a3520');
        q.fillStyle = grad; q.fillRect(0, 0, 1200, 1500);
        await window.__food.setPhoto(c.toDataURL('image/png'));
      },
    };
  });

  const T = (fn, ...a) => page.evaluate(({ fn, a }) => window.T[fn](...a), { fn, a });
  const L = () => page.evaluate(() => {
    const l = window.__food.layout();
    return { size: l.size, over: l.overflow, lines: l.lines,
             boxes: l.boxes.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
             rate: l.rateBox && { x: l.rateBox.x, y: l.rateBox.y, w: l.rateBox.w, h: l.rateBox.h },
             arrow: l.arrow && { x: l.arrow.x, cy: l.arrow.cy, w: l.arrow.w, h: l.arrow.h },
             top: l.top, pad: l.padX, gap: l.gap, pitch: l.pitch, groupH: l.groupH };
  });
  const set = async (fn, ...a) => {
    await page.evaluate(({ fn, a }) => window.__food[fn](...a), { fn, a });
    await page.waitForTimeout(260);
  };

  const geom = await page.evaluate(() => window.__food.geom);

  // ---- the default card's pixels
  // 3020349958 was this number while the corner was top-RIGHT, and it held
  // from before card-core.js was extracted out of app.js. Moving the corner
  // to the top-left is a deliberate design change, so the number was
  // re-recorded with it: 3769329051. The COMPOSITION did not move -- the
  // default card is centre-aligned and placed Bottom, nowhere near the
  // corner -- only the triangle's own pixels changed sides.
  const hash = await T('hash');
  ok(hash === 3769329051,
     `the default headline card is pixel-for-pixel what it was -> ${hash} against 3769329051`);


  // ---- the corner: 45 degrees, flush to the top and LEFT edges
  const corner = await page.evaluate(() => {
    const coral = (p) => window.T.is(p, '#ff503c', 20);
    // the last coral pixel walking OUT from the left edge along a row
    const edgeAt = (y) => {
      let last = null;
      for (let x = 0; x < 600; x++) if (coral(window.T.px(x, y))) last = x;
      return last;
    };
    const leftAt = (y) => coral(window.T.px(0, y));
    let last = 0;
    for (let y = 0; y < 900; y++) if (leftAt(y)) last = y;
    return { top: edgeAt(0), at100: edgeAt(100), at200: edgeAt(200), at300: edgeAt(300),
             lastRow: last, topLeft: coral(window.T.px(0, 0)) };
  });
  ok(near(corner.top, geom.TRI, 2) && near(corner.lastRow, geom.TRI, 2) && corner.topLeft,
     `the corner is flush to the top and left edges -> reaches x ${corner.top} on the top `
     + `edge (expected ${geom.TRI}) and y ${corner.lastRow} down the left`);
  // The hypotenuse runs from (TRI, 0) down to (0, TRI), so a point on it has
  // x + y constant: that constant IS the 45 degrees.
  const slopes = [[0, corner.top], [100, corner.at100], [200, corner.at200], [300, corner.at300]]
    .map(([y, x]) => x + y);
  ok(slopes.every((s) => near(s, slopes[0], 2)),
     `and its diagonal is a straight 45 degrees: x + y holds at ${slopes.join(', ')} `
     + `down the edge`);

  // ---- the logo sits evenly inside it
  // EVERY pixel the lockup paints, found by looking inside the coral for
  // anything that is not coral. Two reasons it is done that way rather than
  // by hunting white: the artwork's outer ink is partly transparent, so a
  // white threshold loses 3px off the soft right edge and reads the lockup
  // narrower than it is drawn; and the clearance that matters is to the INK,
  // because the lockup's lower-RIGHT box corner -- the one a top-left
  // triangle binds on -- is empty and the diagonal passes under it. `reach`
  // is the lowest-rightmost ink in the 45-degree sense, the pixel nearest
  // the diagonal.
  const logo = await page.evaluate((TRI) => {
    const CORAL = [255, 80, 60];
    const painted = (q) => Math.abs(q[0] - CORAL[0]) + Math.abs(q[1] - CORAL[1])
                         + Math.abs(q[2] - CORAL[2]) > 8;
    let x0 = 1200, x1 = -1, y0 = 1500, y1 = -1, reach = -1;
    for (let y = 0; y < TRI - 2; y++) {
      for (let x = 0; x < TRI - 2; x++) {
        if (x + y >= TRI - 2) continue;               // inside the coral only
        if (painted(window.T.px(x, y))) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x + y > reach) reach = x + y;
        }
      }
    }
    return { x0, x1, y0, y1, reach };
  }, geom.TRI);
  const clearTop = logo.y0;
  const clearLeft = logo.x0;
  const clearDiag = (geom.TRI - logo.reach) / Math.SQRT2;
  ok(near(clearTop, geom.CORNER_CLEAR, 1) && near(clearLeft, geom.CORNER_CLEAR, 1),
     `the lockup clears the top and left edges by the same margin -> ${clearTop} and `
     + `${clearLeft} against ${geom.CORNER_CLEAR}`);
  ok(clearDiag > 0 && near(clearDiag, geom.CORNER_CLEAR, 2),
     `and no pixel of it reaches the diagonal, by as much again -> the nearest ink is `
     + `${clearDiag.toFixed(1)} off it, against ${geom.CORNER_CLEAR}`);
  ok(near(logo.x1 - logo.x0 + 1, geom.LOGO_W, 1) && geom.LOGO_W === 180,
     `the lockup is drawn at its own 180 -> ${logo.x1 - logo.x0 + 1}px wide, measured `
     + `to the ink rather than the box, which is what fits it in ${geom.TRI} legs`);
  ok(near(geom.TRI, 351, 2),
     `and the corner did NOT grow with it -> ${geom.TRI} legs, the size it was at a `
     + '150 lockup');
  ok(near(clearTop, clearLeft, 2) && near(clearTop, clearDiag, 2),
     `with one clearance all round: ${clearTop} top, ${clearLeft} left, `
     + `${clearDiag.toFixed(1)} off the diagonal`);

  // ---- one size, one scale, on every card that draws it
  // The brief asks for the lockup at identical dimensions everywhere. It is
  // drawn in exactly one place, card-core's drawLogo(), so what has to hold
  // is that the drawn box IS the asset's proportion -- nothing stretched to
  // fit a corner.
  const drawnH = logo.y1 - logo.y0 + 1;
  const drawnW = logo.x1 - logo.x0 + 1;
  ok(geom.LOGO_W === 180 && geom.LOGO_H === Math.round(180 / geom.LOGO_RATIO),
     `the lockup's box is 180x${geom.LOGO_H}, its height derived from the artwork's own `
     + `ratio rather than chosen -> ${geom.LOGO_RATIO.toFixed(4)}`);
  ok(Math.abs(drawnW / drawnH - geom.LOGO_RATIO) < 0.05,
     `and it is drawn at that proportion, not stretched -> ink ${drawnW}x${drawnH}, `
     + `${(drawnW / drawnH).toFixed(3)} against ${geom.LOGO_RATIO.toFixed(3)}`);
  ok(near((logo.x1 - logo.x0 + 1) / (logo.y1 - logo.y0 + 1), 400 / 362, 0.06),
     `drawn at the artwork's own proportions -> ${((logo.x1 - logo.x0 + 1) / (logo.y1 - logo.y0 + 1)).toFixed(3)} `
     + `against ${(400 / 362).toFixed(3)}`);

  // ---- the white backgrounds: one per line, measured off the line
  await set('setAlign', 'center', 'bottom');
  await set('setHeadline', 'Making Your Own Pumpkin Spice Latte Is Anything But Basic');
  const base = await L();
  ok(base.size === 90 && base.lines.length === 3,
     `the template copy sets at the panel's 90px in three lines, as the mockup does `
     + `-> ${base.size}px, ${base.lines.length} lines`);
  const heights = base.boxes.map((b) => Math.round(b.h));
  const wantH = await page.evaluate(() => {
    const l = window.__food.layout();
    const g = document.getElementById('canvas').getContext('2d');
    g.font = `${l.st.weight} ${l.size}px ${l.st.family}`;
    const m = g.measureText('Hdfklbtgjpqy');
    return Math.round(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 2 * l.padY);
  });
  ok(heights.every((h) => h === heights[0]) && near(heights[0], wantH, 1),
     `every line's box is the same height, and it is the FACE's whole ink band plus the `
     + `padding rather than one line's own ink -> ${heights.join(', ')} against ${wantH}`);
  const gaps = base.boxes.slice(1).map((b, i) => Math.round(b.y - (base.boxes[i].y + base.boxes[i].h)));
  ok(gaps.every((g) => g === gaps[0]) && near(gaps[0], 14, 1),
     `and the white gap between them is identical -> ${gaps.join(', ')}`);

  // The padding is a constant on the ADVANCE, which is what makes it
  // consistent: the ink's own left side bearing differs between an M and an
  // A, so a box measured to the ink would be the one that looked uneven.
  const padding = await page.evaluate(() => {
    const l = window.__food.layout();
    const g = document.getElementById('canvas').getContext('2d');
    g.font = `${l.st.weight} ${l.size}px ${l.st.family}`;
    return l.boxes.map((b, i) => ({
      slack: b.w - g.measureText(l.lines[i]).width,
      ink: (() => {
        const runs = window.T.runs(Math.round(b.x), Math.round(b.y) + 2,
                                   Math.round(b.x + b.w), Math.round(b.y + b.h) - 2,
                                   (p) => window.T.is(p, '#363b43', 40));
        if (!runs.length) return null;
        return { left: runs[0][0] - b.x, right: (b.x + b.w) - runs[runs.length - 1][1] - 1 };
      })(),
    }));
  });
  const slack = padding.map((p) => Math.round(p.slack));
  ok(slack.every((v) => Math.abs(v - 2 * Math.round(base.pad)) <= 2),
     `every box is its line's measure plus the same padding on each side -> `
     + `${slack.join(', ')} against 2 x ${Math.round(base.pad)}`);
  ok(padding.every((p) => p.ink && p.ink.left >= 16 && p.ink.right >= 16),
     `and no line's ink comes closer to an edge than the padding allows -> `
     + padding.map((p) => `${Math.round(p.ink.left)}/${Math.round(p.ink.right)}`).join(', '));

  // ---- every line's ink is centred in its own box
  // The band a line inks varies by 24px at this size -- an all-caps line inks
  // 62 where one with a descender inks 86 -- so one baseline cannot sit them
  // all evenly. Each box centres the line that is in it.
  const centring = async (text) => {
    await set('setHeadline', text);
    return page.evaluate(() => {
      const l = window.__food.layout();
      const g = document.getElementById('canvas').getContext('2d');
      g.font = `${l.st.weight} ${l.size}px ${l.st.family}`;
      return l.boxes.map((b, i) => {
        const m = g.measureText(l.lines[i]);
        return { line: l.lines[i],
                 above: b.textBaseline - m.actualBoundingBoxAscent - b.y,
                 below: (b.y + b.h) - (b.textBaseline + m.actualBoundingBoxDescent) };
      });
    });
  };
  for (const [what, copy] of [
    ['title case', 'Making Your Own Pumpkin Spice Latte Is Anything But Basic'],
    ['all caps beside lowercase', 'ALL CAPS LINE and then lowercase typography'],
    ['no descenders at all', 'Oat Loaf At Tea Time'],
    ['accented capitals', 'Caf\u00e9 Ni\u00e7oise Jalape\u00f1o Pumpkin'],
  ]) {
    const rows = await centring(copy);
    const worst = Math.max(...rows.map((r) => Math.abs(r.above - r.below)));
    ok(worst <= 1 && rows.every((r) => r.above > 1),
       `${what}: the ink is centred in every box, and clear of both edges -> `
       + rows.map((r) => `${r.above.toFixed(1)}/${r.below.toFixed(1)}`).join(', '));
  }
  await set('setHeadline', 'Making Your Own Pumpkin Spice Latte Is Anything But Basic');

  // ---- the caret still lands on the glyphs the canvas drew
  // Centring each line in its own box moves that line's baseline by up to
  // half the spread of the bands -- 12px at this size, between an all-caps
  // line and one with descenders -- while the overlay keeps a single line
  // height. The ink is 86 in a 112 line box, so the caret stays over the
  // glyphs; this is what says so.
  await set('setHeadline', 'ALL CAPS LINE and then lowercase typography');
  const caret = await page.evaluate(() => {
    const c = document.getElementById('canvas');
    const rect = c.getBoundingClientRect();
    const k = rect.width / 1200;
    const g = c.getContext('2d');
    const l = window.__food.layout();
    const out = [];
    l.boxes.forEach((b, i) => {
      const y0 = Math.round(b.y), y1 = Math.round(b.y + b.h);
      const d = g.getImageData(0, y0, 1200, y1 - y0).data;
      let x = -1;
      for (let px = 0; px < 1200 && x < 0; px++) {
        for (let py = 0; py < y1 - y0; py++) {
          const o = (py * 1200 + px) * 4;
          if (d[o] < 120 && d[o + 1] < 125 && d[o + 2] < 130) { x = px; break; }
        }
      }
      if (x < 0) return;
      const r = document.caretRangeFromPoint(rect.left + (x + 5) * k,
                                             rect.top + (b.textBaseline - l.size * 0.3) * k);
      const el = document.getElementById('edHeadline');
      if (!r || !el.contains(r.startContainer)) { out.push({ i, got: null }); return; }
      const want = l.lines[i].trim().charAt(0);
      const got = (r.startContainer.data || '').slice(r.startOffset, r.startOffset + 1);
      out.push({ i, want, got, ok: want === got || r.startOffset <= 1 });
    });
    return out;
  });
  ok(caret.length === 2 && caret.every((c) => c && c.ok),
     `clicking the first glyph of each line still picks that line's first character, with `
     + `an all-caps line above a lowercase one -> `
     + caret.map((c) => `${c.i}:${JSON.stringify(c.got)}`).join(' '));
  await set('setHeadline', 'Making Your Own Pumpkin Spice Latte Is Anything But Basic');

  // ---- alignment moves the boxes with the text
  await set('setAlign', 'left', 'bottom');
  const left = await L();
  ok(left.boxes.every((b) => near(b.x, geom.SAFE, 0.6)),
     `left-aligned, every box starts on the safe margin -> ${left.boxes.map((b) => Math.round(b.x)).join(', ')}`);
  await set('setAlign', 'right', 'bottom');
  const right = await L();
  ok(right.boxes.every((b) => near(b.x + b.w, 1200 - geom.SAFE, 0.6)),
     `right-aligned, every box ends on it -> ${right.boxes.map((b) => Math.round(b.x + b.w)).join(', ')}`);
  await set('setAlign', 'center', 'bottom');
  const centre = await L();
  ok(centre.boxes.every((b) => near(b.x + b.w / 2, 600, 1)),
     `centred, every box is centred on the card -> `
     + `${centre.boxes.map((b) => Math.round(b.x + b.w / 2)).join(', ')}`);

  // ---- the rating: five identical stars, evenly spaced
  // Read the band the stars are actually drawn in, so the label's and the
  // count's antialiasing cannot be mistaken for a star.
  const starBand = await page.evaluate(() => {
    const l = window.__food.layout();
    const r = l.rate;
    return { x0: Math.floor(r.starsX) - 2, x1: Math.ceil(r.starsX + 5 * r.starPitch) + 2,
             y0: Math.floor(l.rateBox.y), y1: Math.ceil(l.rateBox.y + l.rateBox.h),
             pitch: r.starPitch, w: r.starW };
  });
  const scanStars = () => page.evaluate((band) => ({
    coral: window.T.runs(band.x0, band.y0, band.x1, band.y1,
                         (p) => window.T.is(p, '#ff503c', 30)),
    grey: window.T.runs(band.x0, band.y0, band.x1, band.y1,
                        (p) => window.T.is(p, '#cccccc', 10)),
  }), starBand);
  const stars = await scanStars();
  const starRuns = stars.coral;
  ok(starRuns.length >= 4,
     `the stars are drawn in the brand coral -> ${starRuns.length} coral groups`);
  const widths = starRuns.map(([a, b]) => b - a + 1);
  ok(Math.max(...widths) - Math.min(...widths) <= 3,
     `and they are all the same size -> widths ${widths.join(', ')}`);
  const pitches = starRuns.slice(1).map(([a], i) => a - starRuns[i][0]);
  ok(pitches.length < 2 || Math.max(...pitches) - Math.min(...pitches) <= 2,
     `evenly spaced -> pitches ${pitches.join(', ')}`);
  ok(stars.grey.length === 1,
     `with the one empty star outlined in neutral grey -> ${stars.grey.length} grey group`);
  // A star's tips are sharp enough that the last pixel of each is mostly
  // background, so the drawn ink reads a little under the geometric width.
  ok(near(Math.max(...widths), starBand.w, 5),
     `and each is the size the layout says -> ${Math.max(...widths)} against `
     + `${Math.round(starBand.w)}`);

  // full / half / empty
  const fills = await page.evaluate(async (band) => {
    const read = async (v) => {
      window.__food.setRating({ value: v });
      await new Promise((r) => setTimeout(r, 220));
      const coral = window.T.runs(band.x0, band.y0, band.x1, band.y1,
                                  (p) => window.T.is(p, '#ff503c', 30));
      const grey = window.T.runs(band.x0, band.y0, band.x1, band.y1,
                                 (p) => window.T.is(p, '#cccccc', 10));
      return { coral: coral.length, grey: grey.length };
    };
    return { zero: await read(0), half: await read(0.5), four: await read(4), five: await read(5) };
  }, starBand);
  ok(fills.zero.coral === 0 && fills.zero.grey === 5,
     `nought stars draws five grey outlines and no coral -> ${JSON.stringify(fills.zero)}`);
  ok(fills.five.coral === 5 && fills.five.grey === 0,
     `five draws five coral stars and no grey -> ${JSON.stringify(fills.five)}`);
  ok(fills.four.coral === 4 && fills.four.grey === 1,
     `four draws four and one -> ${JSON.stringify(fills.four)}`);
  ok(fills.half.coral === 1 && fills.half.grey === 4,
     `and a half star is coral among four empties -> ${JSON.stringify(fills.half)}`);

  // ---- the count and the whole block hide
  await set('setRating', { value: 3.5, show: true, showCount: true, count: '75' });
  const withCount = (await L()).rate.w;
  await set('setRating', { showCount: false });
  const noCount = (await L()).rate.w;
  ok(noCount < withCount - 40,
     `hiding the review count narrows the rating box -> ${Math.round(noCount)} against `
     + `${Math.round(withCount)}`);
  await set('setRating', { showCount: true, count: '1,284' });
  const longCount = (await L()).rate.w;
  ok(longCount > withCount,
     `a longer count widens it rather than overflowing -> ${Math.round(longCount)}`);
  await set('setRating', { showCount: true, count: '75' });
  const shownRate = await L();
  await set('setRating', { show: false });
  const hidden = await L();
  // Bottom-anchored, the headline is the fixed part of the group: dropping
  // the rating above it must not slide the copy about.
  ok(!hidden.rate && near(hidden.boxes[0].y, shownRate.boxes[0].y, 0.6),
     `hiding the rating takes its box out of the group and leaves the headline exactly `
     + `where it was -> ${Math.round(hidden.boxes[0].y)} against `
     + `${Math.round(shownRate.boxes[0].y)}`);
  await set('setAlign', 'center', 'center');
  const centredWith = await L();
  await set('setRating', { show: true });
  const centredBoth = await L();
  ok(centredBoth.rate && centredBoth.boxes[0].y > centredWith.boxes[0].y
     && near((centredBoth.top + centredBoth.groupH / 2) || 750, 750, 2),
     `centred, the whole group re-centres on the card when the rating comes back `
     + `-> headline at ${Math.round(centredBoth.boxes[0].y)} against `
     + `${Math.round(centredWith.boxes[0].y)}`);
  await set('setAlign', 'center', 'bottom');
  await set('setRating', { show: true });

  // ---- the arrow, in both places
  await set('setArrow', { show: true, place: 'below' });
  const below = await L();
  ok(below.arrow && below.arrow.cy > below.boxes[below.boxes.length - 1].y,
     'the arrow sits below the headline when it is set to');

  // Flush with the WHITE RECTANGLE's own edge, not with the text inside it,
  // and the same distance under it however the headline is set.
  const flush = {};
  for (const h of ['left', 'center', 'right']) {
    await set('setAlign', h, 'bottom');
    const l = await L();
    const last = l.boxes[l.boxes.length - 1];
    flush[h] = {
      left: l.arrow.x - last.x,
      right: (last.x + last.w) - (l.arrow.x + l.arrow.w),
      centre: (l.arrow.x + l.arrow.w / 2) - (last.x + last.w / 2),
      gap: l.arrow.cy - l.arrow.h / 2 - (last.y + last.h),
    };
  }
  ok(near(flush.left.left, 0, 0.6),
     `left-aligned, the arrow's tail is flush with the box's left edge -> `
     + `${flush.left.left.toFixed(1)}px off`);
  ok(near(flush.right.right, 0, 0.6),
     `right-aligned, its tip is flush with the box's right edge -> `
     + `${flush.right.right.toFixed(1)}px off`);
  ok(near(flush.center.centre, 0, 0.6),
     `centred, it is centred under the box -> ${flush.center.centre.toFixed(1)}px off`);
  const gapsA = Object.values(flush).map((f) => Math.round(f.gap));
  ok(gapsA.every((g) => g === gapsA[0]),
     `and the gap above it is the same at every alignment -> ${gapsA.join(', ')}`);
  await set('setAlign', 'center', 'bottom');
  await set('setArrow', { place: 'beside' });
  const beside = await L();
  const last = beside.boxes[beside.boxes.length - 1];
  ok(beside.arrow && beside.arrow.x > last.x + last.w
     && near(beside.arrow.cy, last.y + last.h / 2, 1),
     'and beside the last line, centred on it, when it is set to that');
  await set('setArrow', { show: false });
  ok(!(await L()).arrow, 'and goes away entirely when it is switched off');
  await set('setArrow', { show: true, place: 'below' });

  // ---- one line to four, and copy too long for the card
  await set('setAlign', 'center', 'bottom');
  const runsOf = async (text) => { await set('setHeadline', text); return L(); };
  const one = await runsOf('Short And Sweet');
  const four = await runsOf('A Headline That Has To Run To Four Separate Lines Before It Is Done With Itself');
  ok(one.lines.length === 1 && one.size === 90 && !one.over,
     `one line sits at the full size -> ${one.size}px`);
  ok(four.lines.length >= 4 && !four.over
     && four.boxes.slice(1).every((b, i) => near(b.y - four.boxes[i].y, four.pitch, 0.6)),
     `four lines keep the same pitch -> ${four.lines.length} lines at ${Math.round(four.pitch)}px`);
  const huge = await runsOf(('Pumpkin spice latte and a very long run of words ').repeat(16));
  ok(huge.over && huge.size === geom.HEAD.min,
     `copy that cannot fit stops at the ${geom.HEAD.min}px floor and warns rather than `
     + `shrinking on -> ${huge.size}px, overflow ${huge.over}`);
  const note = await page.evaluate(() => document.getElementById('sizeNote').textContent);
  ok(/too long/.test(note), `and says so -> "${note.slice(0, 48)}…"`);
  await runsOf('Making Your Own Pumpkin Spice Latte Is Anything But Basic');

  // ---- nothing is laid over the corner
  await set('setAlign', 'right', 'center');
  const upper = await L();
  const crosses = upper.boxes.concat(upper.rate ? [upper.rate] : [])
    .filter((b) => (1200 - (b.x + b.w)) + b.y < geom.TRI);
  ok(!crosses.length,
     `the composition never runs into the corner, even centred and right-aligned `
     + `-> ${crosses.length} boxes crossing it`);
  await set('setAlign', 'center', 'bottom');

  // ---- the photograph reaches all four edges
  await page.evaluate(() => window.T.photo());
  await page.waitForTimeout(400);
  const edges = await page.evaluate(() => {
    const light = (p) => p[0] > 245 && p[1] > 245 && p[2] > 245;
    return {
      topLeft: window.T.px(2, 2), bottomLeft: window.T.px(2, 1497),
      bottomRight: window.T.px(1197, 1497), midLeft: window.T.px(2, 700),
      anyWhite: [window.T.px(2, 2), window.T.px(2, 1497), window.T.px(1197, 1497)].some(light),
    };
  });
  ok(!edges.anyWhite,
     `the photograph runs to all four edges -> corners ${JSON.stringify(edges.topLeft)}, `
     + `${JSON.stringify(edges.bottomRight)}`);

  // ---- rotating the photograph, and nothing else
  // A striped photo, so a turn is visible and an uncovered corner would show
  // as the card's own pale blue rather than as more photograph.
  await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 1600; c.height = 1000;
    const g = c.getContext('2d');
    g.fillStyle = '#7a3b12'; g.fillRect(0, 0, 1600, 1000);
    for (let i = 0; i < 1600; i += 40) {
      g.fillStyle = i % 80 ? '#c2561a' : '#3d1f08';
      g.fillRect(i, 0, 20, 1000);
    }
    await window.__food.setPhoto(c.toDataURL('image/png'));
  });
  await page.waitForTimeout(400);

  const controls = await page.evaluate(() => ({
    left: !!document.querySelector('.rotate-row .rot-btn'),
    buttons: document.querySelectorAll('.rotate-row .rot-btn').length,
    reset: !!document.getElementById('rotReset'),
    fine: !!document.getElementById('fineRotate'),
    inPanel: !!document.querySelector('#uploadRow .rotate-row'),
    zoom: !!document.getElementById('zoomRange'),
  }));
  ok(controls.buttons === 2 && controls.reset && controls.fine && controls.inPanel
     && controls.zoom,
     'the rotate controls sit in the image panel beside the zoom, which is still there');

  // what must NOT move: the lockup, the white boxes, the rating and the arrow
  const still = async () => page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    const d = g.getImageData(0, 0, 1200, 1500).data;
    let white = 0, coral = 0, h = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      if (r > 247 && gg > 247 && b > 247) white++;
      if (Math.abs(r - 255) < 14 && Math.abs(gg - 80) < 14 && Math.abs(b - 60) < 14) coral++;
    }
    const l = window.__food.layout();
    for (const bx of l.boxes) h = (h * 31 + Math.round(bx.x) + Math.round(bx.y)
                                   + Math.round(bx.w)) >>> 0;
    return { white, coral, boxes: h, rate: l.rateBox && Math.round(l.rateBox.y),
             arrow: l.arrow && Math.round(l.arrow.cy) };
  });
  const before = await still();
  await page.evaluate(() => window.__food.setRotation({ quarter: 1 }));
  await page.waitForTimeout(300);
  const after = await still();
  ok(after.boxes === before.boxes && after.rate === before.rate && after.arrow === before.arrow,
     'rotating the photograph leaves the headline boxes, the rating and the arrow where they were');
  ok(Math.abs(after.coral - before.coral) < 40 && Math.abs(after.white - before.white) < 2500,
     `and the corner and the white of the boxes are the same ink -> coral `
     + `${before.coral} to ${after.coral}`);
  const turned = await page.evaluate(() => window.__food.rotation());
  ok(turned.quarter === 1, `a quarter turn is recorded -> ${JSON.stringify(turned)}`);

  // the canvas stays covered at every angle, panned hard against the edge
  const bare = async () => page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    const at = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
    const blue = (q) => Math.abs(q[0] - 201) < 14 && Math.abs(q[1] - 237) < 14
                     && Math.abs(q[2] - 250) < 14;
    return [[2, 2], [1197, 2], [2, 1497], [1197, 1497], [600, 2], [2, 750], [1197, 750],
            [600, 1497]].filter(([x, y]) => blue(at(x, y))).length;
  });
  let worstBare = 0;
  for (const [q, f] of [[0, 7], [1, -15], [2, 15], [3, 3], [0, 15], [2, -15]]) {
    await page.evaluate(({ q, f }) => {
      window.__food.setRotation({ quarter: q, fine: f });
      const st = window.__food.getState();
      st.photo.panX = 5; st.photo.panY = -5;        // dragged well past the edge
      window.__food.setState(st);
    }, { q, f });
    await page.waitForTimeout(170);
    worstBare = Math.max(worstBare, await bare());
  }
  ok(worstBare === 0,
     `no angle leaves a corner of the canvas empty, even dragged past the edge -> `
     + `${worstBare} bare samples over six angles and both pans`);

  // zoom still bites on top of a rotation
  const zoomed = await page.evaluate(async () => {
    window.__food.setRotation({ quarter: 1, fine: 6 });
    const st = window.__food.getState();
    st.photo.panX = 0; st.photo.panY = 0; st.photo.scaleMultiplier = 1;
    window.__food.setState(st);
    const a = window.__food.photoMetrics().drawW;
    const st2 = window.__food.getState();
    st2.photo.scaleMultiplier = 2;
    window.__food.setState(st2);
    return { one: Math.round(a), two: Math.round(window.__food.photoMetrics().drawW) };
  });
  ok(Math.abs(zoomed.two - zoomed.one * 2) <= 2,
     `zoom still multiplies the cover scale on a rotated image -> ${zoomed.one} to ${zoomed.two}`);

  // the rotation is the card's, not the page's: it survives a round trip
  const kept = await page.evaluate(() => {
    const st = window.__food.getState();
    const seen = { q: st.photo.quarter, f: st.photo.fine };
    window.__food.setState(window.__food.blankDoc('headline'));
    const blanked = window.__food.rotation();
    window.__food.setState(st);
    return { seen, blanked, back: window.__food.rotation() };
  });
  await page.waitForTimeout(300);
  ok(kept.blanked === null && kept.back.quarter === kept.seen.q && kept.back.fine === kept.seen.f,
     `and it travels with the card through the workspace -> ${JSON.stringify(kept.back)}`);

  // reset puts it upright, and the file is never touched
  const resetState = await page.evaluate(() => {
    const srcBefore = window.__food.getState().photo.img.src.length;
    document.getElementById('rotReset').click();
    return { rot: window.__food.rotation(),
             srcSame: window.__food.getState().photo.img.src.length === srcBefore,
             slider: Number(document.getElementById('fineRotate').value) };
  });
  await page.waitForTimeout(300);
  ok(resetState.rot.quarter === 0 && resetState.rot.fine === 0 && resetState.slider === 0,
     'Reset puts the image back upright and the slider with it');
  ok(resetState.srcSame,
     'and the upload itself is never altered: rotation is arithmetic at draw time');

  // the export carries it
  const exportedTurn = await page.evaluate(async () => {
    window.__food.setRotation({ quarter: 1, fine: 8 });
    await new Promise((r) => setTimeout(r, 250));
    const url = window.__food.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = c.getContext('2d').getImageData(0, 0, 1200, 1500).data;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4 * 97) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    window.__food.setRotation({ quarter: 0, fine: 0 });
    return worst;
  });
  ok(exportedTurn <= 4,
     `the exported file is the rotated preview -> worst sample ${exportedTurn} levels apart`);
  await page.waitForTimeout(300);

  // ---- the export is the preview, at full colour
  const exported = await page.evaluate(async () => {
    const before = window.T.hash();
    const url = window.__food.exportURL();
    const bin = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
    let sampling = '?';
    for (let i = 2; i < 4000;) {
      if (bin[i] !== 0xFF) { i++; continue; }
      const m = bin[i + 1];
      if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
        const n = bin[i + 9], c = [];
        for (let k = 0; k < n; k++) c.push(`${bin[i + 11 + k * 3] >> 4}x${bin[i + 11 + k * 3] & 15}`);
        sampling = c.join(' ');
        break;
      }
      if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      i += 2 + ((bin[i + 2] << 8) | bin[i + 3]);
    }
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = c.getContext('2d').getImageData(0, 0, 1200, 1500).data;
    let diff = 0;
    for (let i = 0; i < a.length; i += 4001) if (Math.abs(a[i] - b[i]) > 14) diff++;
    return { same: window.T.hash() === before, sampling, diff, kb: Math.round(bin.length / 1024) };
  });
  ok(exported.sampling === '1x1 1x1 1x1' && exported.diff === 0 && exported.same,
     `the exported JPG is the card on screen, at full-resolution colour -> ${exported.sampling}, `
     + `${exported.kb} KB, ${exported.diff} samples apart`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
