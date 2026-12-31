// The Meme card: six panel arrangements, a photograph per panel, and the
// white caption strips.
//
// Every number asserted here was measured off the six supplied references,
// which are 1200x1500 and so already in canvas pixels:
//
//   panels are exact equal divisions of the full canvas, with no gutters and
//   no outer margin -- seams at x=600, y=750, y=500/1000 and both;
//   the centre caption's two lines ink 693..741 and 755..803, a pitch of 62
//   at leading 1.00, under white that runs 688..819 unbroken -- so equal
//   strips at that pitch are 70 tall and OVERLAP by 8;
//   a panel caption's box bottom sits 20px above its panel's bottom edge
//   (479 against a 500 seam, 1479 against the card's 1500);
//   the lockup is the card's own 247x34, bottom-centre at y0 1417 or
//   top-left at (43, 39).
//
// The geometry is read off the CANVAS wherever it can be -- scanning for the
// seams and for the white runs -- rather than off the layout object, so a
// layout that agrees with itself and disagrees with the card still fails.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;

// An 8x6 PNG, for the check that goes through the real file input rather
// than through the engine's own setter.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGPQqAjAihgGUgIAKNktAZ5Aedw'
          + 'AAAAASUVORK5CYII=';

const LAYOUTS = {
  single:   [[0, 0, 1200, 1500]],
  twoV:     [[0, 0, 600, 1500], [600, 0, 600, 1500]],
  twoH:     [[0, 0, 1200, 750], [0, 750, 1200, 750]],
  threeH:   [[0, 0, 1200, 500], [0, 500, 1200, 500], [0, 1000, 1200, 500]],
  fourGrid: [[0, 0, 600, 750], [600, 0, 600, 750], [0, 750, 600, 750], [600, 750, 600, 750]],
  textOnly: [],
};

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  const meme = (fn, arg) => page.evaluate(fn, arg);
  const toMeme = () => page.evaluate(() => {
    window.__card.setState(window.__card.blankDoc('meme'));
  });
  const setLayout = (k) => page.evaluate((kk) => window.__card.meme.setLayout(kk), k);
  const settle = () => page.waitForTimeout(260);

  // A solid PNG of a given size and colour, made in the page and handed back
  // as bytes, so a photograph in the test is a real decoded file.
  const solid = (w, h, hex) => page.evaluate(([W, H, C]) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = C;
    x.fillRect(0, 0, W, H);
    return c.toDataURL('image/png').split(',')[1];
  }, [w, h, hex]);

  const upload = async (i, w, h, hex) => {
    const b64 = await solid(w, h, hex);
    await page.setInputFiles(`#memeFile${i}`, {
      name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
    await settle();
  };

  // Where the card is on screen, so the suite drives it with a real pointer
  // rather than by calling the setters.
  const canvasAt = async (cx, cy) => {
    const box = await page.locator('#canvas').boundingBox();
    return { x: box.x + (cx / 1200) * box.width, y: box.y + (cy / 1500) * box.height };
  };
  // Click a caption the way a writer does. Nothing of the overlay sits over
  // a caption's words any more, so this is an ORDINARY click on the
  // editable -- which is the whole point of the change this suite guards.
  const clickCap = async (cap) => {
    await page.click(cap === 4 ? '#edMemeCentre' : `#edMeme${cap}`);
    await settle();
  };

  const pixels = () => page.evaluate(() => {
    const c = document.getElementById('canvas');
    return Array.from(c.getContext('2d').getImageData(0, 0, 1200, 1500).data);
  });

  const sample = (pts) => page.evaluate((list) => {
    const x = document.getElementById('canvas').getContext('2d');
    return list.map(([px, py]) => {
      const d = x.getImageData(px, py, 1, 1).data;
      return [d[0], d[1], d[2]];
    });
  }, pts);

  await toMeme();
  await settle();

  ok(await page.evaluate(() => window.__card.cardStyle()) === 'meme',
     'the engine takes a meme card');

  /* ---------- 1. the arrangements, measured off the canvas ---------- */

  // Each panel gets its own solid colour, so a seam is a colour change and
  // the rects can be found by scanning rather than trusted from the layout.
  const TINT = ['#ff0000', '#00ff00', '#0000ff', '#ffff00'];
  for (const key of Object.keys(LAYOUTS)) {
    await setLayout(key);
    await settle();
    const want = LAYOUTS[key];
    const got = await page.evaluate(() => window.__card.meme.rects());
    const same = got.length === want.length && want.every((r, i) =>
      near(got[i].x, r[0], 0.001) && near(got[i].y, r[1], 0.001)
      && near(got[i].w, r[2], 0.001) && near(got[i].h, r[3], 0.001));
    ok(same, `${key}: ${want.length} panel(s), equal divisions of the full canvas`
      + (same ? '' : ` -> ${JSON.stringify(got)}`));
    if (!want.length) continue;

    await page.evaluate(() => {
      for (let i = 0; i <= 4; i++) window.__card.meme.setCap(i, { shown: false });
    });
    for (let i = 0; i < want.length; i++) await upload(i, 40, 40, TINT[i]);
    await settle();
    // Four points well inside each panel must be that panel's own colour,
    // which is what says a photograph fills its panel and only its panel.
    const pts = [];
    want.forEach(([x, y, w, h]) => {
      pts.push([x + 8, y + 8], [x + w - 8, y + 8], [x + 8, y + h - 8], [x + w - 8, y + h - 8]);
    });
    const got2 = await sample(pts);
    const bad = [];
    want.forEach(([x, y, w, h], i) => {
      const hex = TINT[i];
      const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16),
            b = parseInt(hex.slice(5, 7), 16);
      for (let k = 0; k < 4; k++) {
        const p = got2[i * 4 + k];
        if (Math.abs(p[0] - r) + Math.abs(p[1] - g) + Math.abs(p[2] - b) > 24) bad.push([i, k, p]);
      }
    });
    ok(bad.length === 0, `${key}: every panel's corners carry that panel's own photograph`
      + (bad.length ? ` -> ${JSON.stringify(bad.slice(0, 3))}` : ''));
    // And nothing crossed a seam: on a vertical seam the two sides differ.
    if (key === 'twoV' || key === 'fourGrid') {
      const pair = await sample([[596, 40], [604, 40]]);
      ok(pair[0].join() !== pair[1].join(), `${key}: the vertical seam at x=600 is a real edge`);
    }
    if (key === 'twoH' || key === 'fourGrid') {
      const pair = await sample([[40, 746], [40, 754]]);
      ok(pair[0].join() !== pair[1].join(), `${key}: the horizontal seam at y=750 is a real edge`);
    }
    // Clean up, so the next arrangement starts from empty panels.
    await page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.__card.meme.removePanel(i);
    }, want.length);
    await toMeme();
    await settle();
  }

  /* ---------- 2. the centre caption's strips ---------- */

  await toMeme();
  await setLayout('single');
  await settle();

  const strips = await page.evaluate(() => {
    const L = window.__card.layout();
    const b = L.blocks.find((x) => x.cap === 4);
    return { size: b.size, lines: b.lines.slice(), top: b.top, totalH: b.totalH,
             boxH: b.boxH, strips: b.strips.map((s) => ({ ...s })) };
  });
  ok(strips.lines.length === 2, `the reference's two lines -> ${strips.lines.length}`);
  ok(strips.size === 65, `the centre caption is set at 65 -> ${strips.size}`);
  const pitch = strips.size;
  ok(strips.boxH > pitch,
     `the strips OVERLAP, so one white mass: box ${strips.boxH.toFixed(1)} over a pitch of ${pitch}`);
  ok(near(strips.strips[1].y - strips.strips[0].y, pitch, 0.5),
     'the second strip is exactly one line pitch below the first');
  ok(near(strips.top + strips.totalH / 2, 750, 1),
     `the block is centred on the card -> ${(strips.top + strips.totalH / 2).toFixed(1)}`);

  // The same thing off the canvas: one unbroken run of white, as tall as the
  // block, with the wider line's extent at the top and the narrower one's
  // below it.
  const white = await page.evaluate(() => {
    const x = document.getElementById('canvas').getContext('2d');
    const d = x.getImageData(0, 0, 1200, 1500).data;
    const isW = (px, py) => {
      const i = (py * 1200 + px) * 4;
      return d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250;
    };
    let y0 = -1, y1 = -1;
    for (let y = 0; y < 1500; y++) {
      let n = 0;
      for (let px = 0; px < 1200; px++) if (isW(px, y)) n++;
      if (n > 50) { if (y0 < 0) y0 = y; y1 = y; }
      else if (y0 >= 0 && y > y1 + 1 && y < 1400) break;
    }
    const row = (y) => {
      const xs = [];
      for (let px = 0; px < 1200; px++) if (isW(px, y)) xs.push(px);
      return xs.length ? [xs[0], xs[xs.length - 1]] : null;
    };
    return { y0, y1, first: row(y0 + 2), last: row(y1 - 2) };
  });
  ok(near(white.y0, strips.top, 1.5) && near(white.y1, strips.top + strips.totalH, 2),
     `the white on the canvas is the block the layout says -> ${white.y0}..${white.y1} `
     + `against ${strips.top.toFixed(1)}..${(strips.top + strips.totalH).toFixed(1)}`);
  ok(white.first[1] - white.first[0] > white.last[1] - white.last[0],
     'each line gets its own fitted strip rather than one box across the panel');
  ok(near((white.first[0] + white.first[1]) / 2, 600, 2),
     `the strip is centred on the card -> ${((white.first[0] + white.first[1]) / 2).toFixed(1)}`);

  // The padding is on the ADVANCE, not on the ink.
  const pad = await page.evaluate(() => {
    const L = window.__card.layout();
    const b = L.blocks.find((x) => x.cap === 4);
    const s = window.__card.meme.spec;
    const adv = window.__card.meme.measure(b.lines[0], b.st, b.size);
    return { padX: s.padX * b.size, got: (b.strips[0].w - adv) / 2 };
  });
  ok(near(pad.got, pad.padX, 0.5),
     `the strip is the line's advance plus 0.22em each side -> ${pad.got.toFixed(2)} against ${pad.padX.toFixed(2)}`);

  /* ---------- 3. a panel caption sits 20px above its panel ---------- */

  await setLayout('threeH');
  await settle();
  const caps = await page.evaluate(() => {
    const L = window.__card.layout();
    return { side: L.logoSide, logoX: L.logoX, logoTop: L.logoTop,
             blocks: L.blocks.map((b) => ({ cap: b.cap, size: b.size, top: b.top,
               totalH: b.totalH, rect: b.rect })) };
  });
  ok(caps.blocks.length === 3 && caps.blocks.every((b) => b.cap < 3),
     `three stacked panels open with a caption each -> ${caps.blocks.length}`);
  ok(caps.blocks.every((b) => b.size === 45), 'a panel caption is set at 45');
  const edges = caps.blocks.map((b) => (b.rect.y + b.rect.h) - (b.top + b.totalH));
  ok(edges.every((e) => near(e, 20, 0.5)),
     `each caption's box bottom is 20px above its panel's bottom -> ${edges.map((e) => e.toFixed(1))}`);

  /* ---------- 4. the lockup gets out of the way ---------- */

  ok(caps.side === 'topleft' && near(caps.logoX, 43, 0.5) && near(caps.logoTop, 39, 0.5),
     `a caption in the bottom panel moves the lockup top-left -> ${caps.side} `
     + `at (${caps.logoX}, ${caps.logoTop})`);
  await setLayout('single');
  await settle();
  const solo = await page.evaluate(() => {
    const L = window.__card.layout();
    return { side: L.logoSide, logoTop: L.logoTop, logoX: L.logoX };
  });
  ok(solo.side === 'bottom' && near(solo.logoTop, 1417, 0.5) && near(solo.logoX, 476.5, 0.5),
     `with nothing in its way the lockup stays where every other card draws it -> `
     + `${solo.side} at (${solo.logoX}, ${solo.logoTop})`);

  // Nothing can override it: the Logo position control is gone, so "always
  // on the bottom unless a caption is there" is true of every card.
  ok(await page.evaluate(() => !window.__card.meme.setLogoPos
     && !document.querySelector('.ctl-meme-logo')),
     'and nothing can override it \u2014 there is no Logo position control');

  // But the corner it moves to is NOT automatically free. Measured: the
  // top-left lockup runs x 43..290, y 39..73, the template's own caption at
  // Top inks from x 290 and just clears it, and a longer one inks from 123
  // and does not. So the card still has to say so.
  await setLayout('threeH');
  await page.evaluate(() => window.__card.meme.setCap(0, { place: 'top' }));
  await settle();
  const shortTop = await page.evaluate(() => ({
    side: window.__card.layout().logoSide,
    hit: window.__card.layout().logoHit,
    x: Math.round(window.__card.layout().blocks.find((b) => b.cap === 0).strips[0].x),
  }));
  ok(shortTop.side === 'topleft' && !shortTop.hit,
     `a short caption at Top clears the corner the lockup moved to -> inks from `
     + `x ${shortTop.x}`);
  await page.evaluate(() => {
    const el = document.getElementById('edMeme0');
    el.textContent = 'A much longer caption line that runs the width';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  const longTop = await page.evaluate(() => ({
    hit: window.__card.layout().logoHit,
    note: document.getElementById('sizeNote').textContent,
    x: Math.round(window.__card.layout().blocks.find((b) => b.cap === 0).strips[0].x),
  }));
  ok(longTop.hit && /logo/i.test(longTop.note),
     `a long one does not, and the card says so -> inks from x ${longTop.x}, `
     + `"${longTop.note.trim()}"`);

  /* ---------- 5. the captions are independent ---------- */

  await toMeme();
  await setLayout('threeH');
  await settle();
  await clickCap(0);
  ok(await page.evaluate(() => document.activeElement.id) === 'edMeme0',
     'clicking a caption on the card puts the caret in it');
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText('Panel one only');
  await settle();
  const after = await page.evaluate(() => [0, 1, 2].map((i) =>
    document.getElementById(`edMeme${i}`).textContent));
  ok(after[0] === 'Panel one only' && /line 2$/.test(after[1]) && /line 3$/.test(after[2]),
     `editing one caption leaves the others alone -> ${JSON.stringify(after)}`);

  /* ---------- 6. a caption too long is refused, not overflowed ---------- */

  const before = await page.evaluate(() => document.getElementById('edMeme1').innerHTML);
  await clickCap(1);
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(('A caption long enough to fill its panel many times over. ').repeat(28));
  await settle();
  const refused = await page.evaluate(() => ({
    html: document.getElementById('edMeme1').innerHTML,
    note: document.getElementById('sizeNote').textContent,
  }));
  ok(refused.html === before,
     'a caption that will not fit is refused whole, and the card is not changed');
  ok(/shorten/i.test(refused.note), `and the card says so -> "${refused.note.trim()}"`);

  /* ---------- 7. a photograph cannot be dragged out of its panel ---------- */

  await toMeme();
  await setLayout('fourGrid');
  await page.evaluate(() => {
    for (let i = 0; i <= 4; i++) window.__card.meme.setCap(i, { shown: false });
  });
  await settle();
  await upload(0, 40, 40, '#ff0000');
  await page.evaluate(() => { window.__card.meme.panels[0].scaleMultiplier = 2; });
  await settle();
  for (const [dx, dy] of [[900, 0], [-900, 0], [0, 900], [0, -900]]) {
    const a = await canvasAt(300, 375);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + dx, a.y + dy, { steps: 6 });
    await page.mouse.up();
    await settle();
  }
  const neighbours = await sample([[610, 10], [1190, 10], [10, 760], [590, 1490],
                                   [610, 1490], [1190, 740]]);
  const red = neighbours.filter((p) => p[0] > 150 && p[1] < 100 && p[2] < 100);
  ok(red.length === 0,
     `dragging a photograph hard against every edge keeps it inside its own panel -> `
     + `${red.length} neighbour samples carried it`);
  const inside = await sample([[20, 20], [580, 20], [20, 730], [580, 730]]);
  ok(inside.every((p) => p[0] > 150 && p[1] < 100 && p[2] < 100),
     'and its own panel is still filled corner to corner');

  /* ---------- 7b. a caption drags, and only inside its panel ---------- */

  await toMeme();
  await setLayout('threeH');
  await settle();
  const capBefore = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.cap === 1);
    return { top: b.top, rect: b.rect, totalH: b.totalH, st: { centreX: b.st.centreX } };
  });
  // TEXT DOES NOT MOVE UNDER THE POINTER on this card. There is no handle
  // to grab, and dragging the white strip itself leaves the caption exactly
  // where it was -- dragging belongs to the photographs alone.
  ok(await page.evaluate(() => document.querySelectorAll('.meme-grip').length === 0),
     'a caption has no drag handle');
  {
    const from = await canvasAt(capBefore.st.centreX, capBefore.top + capBefore.totalH / 2);
    const to = await canvasAt(capBefore.st.centreX, capBefore.rect.y - 400);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await settle();
  }
  const capAfter = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.cap === 1);
    return { top: b.top, rect: b.rect, totalH: b.totalH };
  });
  ok(near(capAfter.top, capBefore.top, 0.01),
     `and dragging its strip moves nothing -> ${capAfter.top.toFixed(1)} against `
     + `${capBefore.top.toFixed(1)}`);

  // The three buttons are the WHOLE of where a caption can go, so each one
  // is checked against its own panel's margins.
  for (const [place, want] of [['top', 'top'], ['center', 'centre'], ['bottom', 'bottom']]) {
    await page.evaluate((p) => window.__card.meme.setCap(1, { place: p }), place);
    await settle();
    const at = await page.evaluate(() => {
      const b = window.__card.layout().blocks.find((x) => x.cap === 1);
      return { fromTop: b.top - b.rect.y,
               fromBottom: (b.rect.y + b.rect.h) - (b.top + b.totalH),
               mid: (b.top + b.totalH / 2) - (b.rect.y + b.rect.h / 2) };
    });
    const good = place === 'top' ? near(at.fromTop, 20, 0.5)
               : place === 'bottom' ? near(at.fromBottom, 20, 0.5)
               : near(at.mid, 0, 0.5);
    ok(good, `${want} puts the caption where it says -> ${JSON.stringify(
      { top: +at.fromTop.toFixed(1), bottom: +at.fromBottom.toFixed(1) })}`);
  }
  await page.evaluate(() => window.__card.meme.setCap(1, { place: 'bottom' }));
  await settle();

  /* ---------- 7b2. one caption treatment or the other ---------- */

  // Every reference uses one or the other, and with both on they overlap.
  await toMeme();
  await setLayout('threeH');
  await settle();
  const onCentre = await page.evaluate(() => {
    window.__card.meme.setCap(4, { shown: true });
    return { caps: window.__card.meme.caps.map((c) => !!c.shown),
             words: [0, 1, 2].map((i) => document.getElementById(`edMeme${i}`).textContent) };
  });
  await settle();
  ok(onCentre.caps[4] && !onCentre.caps.slice(0, 4).some(Boolean),
     `switching Meme text on switches every panel caption off -> `
     + `${JSON.stringify(onCentre.caps)}`);
  ok(onCentre.words.every((w) => /line \d$/.test(w)),
     'and the words of the captions that went dark are still there');
  const onPanel = await page.evaluate(() => {
    window.__card.meme.setCap(1, { shown: true });
    return window.__card.meme.caps.map((c) => !!c.shown);
  });
  await settle();
  ok(onPanel[1] && !onPanel[4],
     `and switching a panel caption on switches Meme text off -> ${JSON.stringify(onPanel)}`);

  /* ---------- 7c. the caption's box colour ---------- */

  const yellow = await page.evaluate(() => {
    window.__card.meme.setCap(1, { box: 'yellow' });
    return null;
  });
  await settle();
  const swatch = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.cap === 1);
    const r = b.strips[0];
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(Math.round(r.x + 3), Math.round(r.y + 3), 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  ok(Math.abs(swatch[0] - 0xf2) + Math.abs(swatch[1] - 0xce) + Math.abs(swatch[2] - 0x32) < 8,
     `a caption can take the published card's yellow -> rgb(${swatch.join(',')})`);
  await page.evaluate(() => window.__card.meme.setCap(1, { box: 'white' }));
  await settle();

  /* ---------- 7d. the caption is a text field, not a drag target ------- */

  await toMeme();
  await setLayout('threeH');
  await settle();
  const reach = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.cap === 0);
    const box = document.getElementById('canvas').getBoundingClientRect();
    const x = box.left + (b.st.centreX / 1200) * box.width;
    const y = box.top + ((b.top + b.totalH / 2) / 1500) * box.height;
    const el = document.elementFromPoint(x, y);
    return { id: el && el.id, cursor: el && getComputedStyle(el).cursor,
             caret: getComputedStyle(document.getElementById('edMeme0')).caretColor };
  });
  ok(reach.id === 'edMeme0',
     `the pointer over a caption's words finds the EDITABLE -> ${reach.id}`);
  ok(reach.cursor === 'text', `and the cursor says so -> ${reach.cursor}`);
  // The fault this was written for: --card-ink is the CARD's ink, which a
  // meme card leaves at White, so the caret was white on a white strip and
  // there was nothing at all to show where the typing would go.
  ok(reach.caret === 'rgb(54, 59, 67)',
     `and the caret is the charcoal the caption is DRAWN in, not the card's `
     + `white -> ${reach.caret}`);
  await page.dblclick('#edMeme0');
  await settle();
  const word = await page.evaluate(() => String(window.getSelection()));
  ok(word.trim().length > 0 && !word.trim().includes(' '),
     `double-click inside a caption selects a word -> "${word}"`);

  /* ---------- 7e. a file dropped on the card is never the browser's ----- */

  // The overlay's rects sit ABOVE the canvas and are not descendants of it,
  // so a listener bound to the canvas never saw a dragover over one.
  // Nothing called preventDefault(), and the browser then navigated the page
  // to the image, taking the workspace and every unsaved card with it.
  // Measured at the time: false over a meme panel AND over a headline
  // card's inset frame. This is the regression that must never come back.
  const dragAt = (cx, cy) => page.evaluate(([x0, y0]) => {
    const box = document.getElementById('canvas').getBoundingClientRect();
    const x = box.left + (x0 / 1200) * box.width;
    const y = box.top + (y0 / 1500) * box.height;
    const el = document.elementFromPoint(x, y);
    const ev = new DragEvent('dragover',
      { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: new DataTransfer() });
    el.dispatchEvent(ev);
    return { on: el.id || el.getAttribute('class') || el.tagName, prevented: ev.defaultPrevented };
  }, [cx, cy]);

  const overPanel = await dragAt(600, 200);
  const overCap = await dragAt(600, 455);
  ok(overPanel.prevented && overCap.prevented,
     `meme: a file dragged over a panel and over a caption is the card's -> `
     + `${JSON.stringify([overPanel, overCap])}`);

  await page.evaluate(() => window.__card.setState(window.__card.blankDoc('headline')));
  await page.waitForTimeout(500);
  await page.setInputFiles('#imageFile', {
    name: 'support.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await page.waitForTimeout(700);
  const overInset = await page.evaluate(() => {
    const st = window.__card.getState().image;
    const box = document.getElementById('canvas').getBoundingClientRect();
    const x = box.left + ((st.x + st.w / 2) / 1200) * box.width;
    const y = box.top + ((st.y + st.h / 2) / 1500) * box.height;
    const el = document.elementFromPoint(x, y);
    const ev = new DragEvent('dragover',
      { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: new DataTransfer() });
    el.dispatchEvent(ev);
    return { on: el.getAttribute('class'), prevented: ev.defaultPrevented };
  });
  ok(overInset.prevented,
     `headline: and over the inset image's own frame -> ${JSON.stringify(overInset)}`);

  /* ---------- 7f. dragging a photograph to another panel --------------- */

  await toMeme();
  await setLayout('threeH');
  await settle();
  await upload(0, 40, 40, '#ff0000');
  await clickCap(0);
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText('FIRST');
  await settle();

  // Inside its OWN panel the drag is the crop and moves nothing.
  {
    const a = await canvasAt(600, 250);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + 60, a.y + 20, { steps: 5 });
    await page.mouse.up();
    await settle();
  }
  const kept0 = await page.evaluate(() => ({
    still0: !!window.__card.meme.panels[0],
    cap0: document.getElementById('edMeme0').textContent,
  }));
  ok(kept0.still0 && kept0.cap0 === 'FIRST',
     `a drag released inside its own panel is the crop and moves nothing -> `
     + `${JSON.stringify(kept0)}`);

  // Across into another panel: the pan freezes and both panels say so.
  {
    const a = await canvasAt(600, 250);
    const b2 = await canvasAt(600, 1250);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b2.x, b2.y, { steps: 10 });
    const armed = await page.evaluate(() => ({
      target: !!document.querySelector('.meme-hit.is-target'),
      source: !!document.querySelector('.meme-hit.is-source'),
    }));
    ok(armed.target && armed.source,
       `over another panel the drag becomes a move and both panels say so -> `
       + `${JSON.stringify(armed)}`);
    await page.mouse.move(a.x + 40, a.y, { steps: 6 });
    const back = await page.evaluate(() => !!document.querySelector('.meme-hit.is-target'));
    ok(!back, 'and dragging back into its own panel takes the move off again');
    await page.mouse.move(b2.x, b2.y, { steps: 8 });
    await page.mouse.up();
    await settle();
  }
  const traded = await page.evaluate(() => ({
    photo0: !!window.__card.meme.panels[0],
    photo2: !!window.__card.meme.panels[2],
    caps: [0, 1, 2].map((i) => document.getElementById(`edMeme${i}`).textContent),
  }));
  ok(!traded.photo0 && traded.photo2 && traded.caps[2] === 'FIRST',
     `the two panels trade places, caption and all -> ${JSON.stringify(traded)}`);

  /* ---------- 8. reorder moves the photograph and its caption together --- */

  await toMeme();
  await setLayout('threeH');
  await settle();
  await upload(0, 40, 40, '#ff0000');
  await upload(2, 40, 40, '#0000ff');
  await settle();
  await page.evaluate(() => window.__card.meme.movePanel(2, -1));
  await settle();
  const moved = await page.evaluate(() => ({
    caps: [0, 1, 2].map((i) => document.getElementById(`edMeme${i}`).textContent),
  }));
  const colours = await sample([[600, 250], [600, 750], [600, 1250]]);
  ok(/line 3$/.test(moved.caps[1]) && /line 2$/.test(moved.caps[2]),
     `the caption travels with its panel -> ${JSON.stringify(moved.caps)}`);
  ok(colours[1][2] > 150 && colours[1][0] < 100,
     'and so does the photograph: the blue panel is the middle one now');

  /* ---------- 9. an arrangement change keeps what it cannot show ---------- */

  await toMeme();
  await setLayout('fourGrid');
  await settle();
  await upload(3, 40, 40, '#00ff00');
  await page.evaluate(() => window.__card.meme.setCap(3, { shown: true }));
  await settle();
  await clickCap(3);
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText('Panel four');
  await settle();
  await setLayout('single');
  await settle();
  await setLayout('fourGrid');
  await settle();
  const kept = await page.evaluate(() => ({
    text: document.getElementById('edMeme3').textContent,
    photo: !!window.__card.meme.panels[3],
  }));
  ok(kept.text === 'Panel four' && kept.photo,
     `4 -> 1 -> 4 brings the fourth panel's photograph and caption back -> `
     + `"${kept.text}", photo ${kept.photo}`);

  /* ---------- 10. the round trip ---------- */

  const a1 = await pixels();
  const round = await page.evaluate(() => {
    const st = window.__card.getState();
    window.__card.setState(window.__card.blankDoc('headline'));
    window.__card.setState(st);
    return true;
  });
  await page.waitForTimeout(600);
  const a2 = await pixels();
  let diff = 0;
  for (let i = 0; i < a1.length; i++) if (a1[i] !== a2[i]) diff++;
  ok(round && diff === 0, `saving and reopening a meme card is pixel-identical -> ${diff} bytes differ`);

  /* ---------- 11. the preview is the export ---------- */

  const parity = await page.evaluate(() => new Promise((res) => {
    const url = window.__card.exportURL();
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1200; c.height = 1500;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const live = document.getElementById('canvas').getContext('2d')
        .getImageData(0, 0, 1200, 1500).data;
      const out = x.getImageData(0, 0, 1200, 1500).data;
      let worst = 0;
      for (let i = 0; i < live.length; i += 4 * 97) {
        worst = Math.max(worst, Math.abs(live[i] - out[i]),
                         Math.abs(live[i + 1] - out[i + 1]), Math.abs(live[i + 2] - out[i + 2]));
      }
      res(worst);
    };
    img.src = url;
  }));
  ok(parity <= 10, `the exported file is the card on screen -> worst sample ${parity} levels apart`);

  /* ---------- 12. the toolbar ---------- */

  await page.evaluate(() => window.__carousel && window.__carousel.setStyle
    ? window.__carousel.setStyle('meme') : null);
  await page.waitForTimeout(400);
  const bar = await page.evaluate(() => {
    // OFFERED, not DRAWN. The three inspector pages show one TAB of the
    // panel at a time, so `offsetParent` answers "is this the tab I am on"
    // rather than "does a meme card have this control", which is what every
    // assertion below is about. `closest('[hidden]')` is `syncStyleBar()`'s
    // own answer and the tab filter is pure CSS on `data-tab`, so the two
    // cannot be confused.
    const live = (sel) => {
      const el = document.querySelector(sel);
      return !!(el && !el.closest('[hidden]'));
    };
    return {
      title: document.getElementById('toolsTitle').textContent,
      panel: (document.querySelector(
        '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
        .dataset?.style || null,
      // The style panels are `display: contents`, so they have no box of
      // their own -- not hidden is the whole of "on screen" for one.
      memePanel: !document.getElementById('panelMeme').hidden,
      layout: live('.ctl-meme-layout'),
      photos: live('.ctl-meme-photos'),
      show: live('.ctl-meme-show'),
      cap: live('.ctl-meme-cap'),
      logo: !!document.querySelector('.ctl-meme-logo'),
      // not on a meme card: the panels ARE the pictures
      support: live('.ctl-support'),
      social: live('.ctl-social'),
      image: live('.ctl-image'),
      gradient: live('.ctl-gradient'),
      place: live('.ctl-place'),
      font: live('.ctl-font'),
      text: live('.ctl-text'),
      // and not Align: a caption is centred on its panel, so Left was a
      // setting with one right answer.
      align: live('.ctl-align'),
      // shared and kept
      lockup: live('.ctl-logo'),
      emphasis: live('.ctl-emphasis'),
      boxes: [...document.querySelectorAll('#memeCapRow .segmented')].length,
      options: [...document.querySelectorAll('#memeLayoutSelect option')].map((o) => o.value),
    };
  });
  ok(bar.memePanel && bar.layout && bar.photos && bar.show && bar.cap && !bar.logo,
     `the Meme panel is on screen with its four groups, and no Logo position `
     + `control -> ${JSON.stringify(bar).slice(0, 140)}`);
  // WHICH PANEL IS SHOWING, read off the panel rather than off the heading:
  // the inspector heads its column `Customize` on every card and says which
  // one it is on with the panel it draws.
  ok(bar.panel === 'meme',
     `and the toolbar is the meme card's -> "${bar.panel}" panel, headed "${bar.title}"`);
  ok(!bar.support && !bar.social && !bar.image && !bar.gradient && !bar.place
     && !bar.font && !bar.text && !bar.align,
     'the background image, the inset pictures, the scrim, Place, Font, Text '
     + 'colour and Align are not on a meme card');
  ok(bar.lockup && bar.emphasis,
     'the lockup and Emphasis are shared and stay');
  ok(bar.boxes === 2, `the caption carries Placement and Box colour -> ${bar.boxes} segmented controls`);
  ok(bar.options.join(',') === 'single,twoV,twoH,threeH,fourGrid,textOnly',
     `six arrangements in the selector -> ${bar.options.join(',')}`);

  /* ---------- 12b. there is no alignment left to get wrong ---------- */

  // Measured on a TWO-PANEL card, where a panel's centre axis is not the
  // card's: a caption centres on the panel it is in, and asking for Left
  // changes nothing on the canvas or in the overlay, because alignLeft() is
  // the one predicate both of them read.
  await setLayout('twoV');
  await page.evaluate(() => {
    window.__card.meme.setCap(0, { shown: true, place: 'bottom' });
    const el = document.getElementById('edMeme0');
    el.textContent = 'Caption one';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  const readCentre = () => page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.cap === 0);
    const st = b.strips[0];
    return { mid: st.x + st.w / 2, panel: b.rect.x + b.rect.w / 2,
             css: getComputedStyle(document.getElementById('edMeme0')).textAlign };
  });
  const alignBefore = await readCentre();
  await page.evaluate(() => window.__card.setAlign('left'));
  await settle();
  const alignAfter = await readCentre();
  ok(near(alignAfter.mid, alignAfter.panel, 0.6),
     `a caption's strip is centred on its own panel -> ${alignAfter.mid.toFixed(1)} `
     + `against the panel's ${alignAfter.panel.toFixed(1)}`);
  ok(near(alignAfter.mid, alignBefore.mid, 0.01),
     `and asking for Left moves it not at all -> ${alignBefore.mid.toFixed(2)} `
     + `then ${alignAfter.mid.toFixed(2)}`);
  ok(alignBefore.css === 'center' && alignAfter.css === 'center',
     `the overlay agrees, so the caret stays on the glyphs -> ${alignAfter.css}`);
  await page.evaluate(() => {
    window.__card.setAlign('center');
    window.__card.meme.setCap(0, { shown: false });
  });
  await settle();

  /* ---------- 13. the real file input ---------- */

  await page.evaluate(() => window.__card.meme.setLayout('twoV'));
  await page.waitForTimeout(300);
  await page.setInputFiles('#memeFile1', {
    name: 'panel.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => !!(window.__card.meme.panels[1]
     && window.__card.meme.panels[1].img)),
     'a photograph arrives through the toolbar’s own file input');

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
