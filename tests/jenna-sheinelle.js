// TODAY with Jenna & Sheinelle -- a second brand in the one card engine.
//
// The claim being tested is narrow and specific: the SAME engine renders
// both brands, a brand record changes only the four things it owns -- the
// faces, the gradient's target palette, the lockup and the meme caption
// boxes -- and the TODAY cards cannot see any of it. So the checks come in
// two halves: what the record changes, measured against the supplied
// reference sheet in canvas pixels; and what it must not change, measured
// on the Carousel Builder standing beside it.
//
// Every number below is measured off `QUOTE TEMPLATES.jpg`, which is
// sixteen 1200x1500 tiles -- four content types across Place and Align --
// so the figures are canvas pixels and not estimates.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const JS = `${BASE}/social-templates/jenna-sheinelle/index.html`;
const TODAY = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

// The ground and the Rose swatch, as the reference sheet measures them. The
// ground is rgb(201,237,251) -- CARD_BG itself, which is the point: the
// brand changes the scrim's colour, not the card's.
const GROUND = [201, 237, 250];
const ROSE = [196, 102, 147];

const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  // The kit's stylesheet carries an @import of Adobe's own analytics host,
  // which is not where the faces come from and may be unreachable behind a
  // proxy. A failure to fetch it says nothing about the type, so it is not
  // counted -- every other console error still is.
  const ANALYTICS = /ERR_TUNNEL_CONNECTION_FAILED|p\.typekit\.net/;
  page.on('console', (m) => {
    if (m.type() === 'error' && !ANALYTICS.test(m.text())) errs.push('CON: ' + m.text());
  });

  const open = async (url) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__card && window.__card.exportURL);
    // The engine gates its first render on document.fonts; waiting for the
    // kit matters here more than anywhere, because every measurement below
    // is of type set in it.
    await page.evaluate(() => window.__fontsReady);
    await page.waitForTimeout(400);
  };

  const px = (x, y) => page.evaluate(([a, b]) => {
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(a, b, 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [x, y]);

  const load = (style) => page.evaluate((s) => {
    window.__card.setState(window.__card.blankDoc(s));
  }, style).then(() => page.waitForTimeout(400));

  /* ---- THE WORKSPACE OPENS, AND IT IS THE SAME ENGINE ---- */

  await open(JS);
  const boot = await page.evaluate(() => ({
    brand: window.__card.brand.key,
    family: window.__card.styles.HEAD_STYLES.sans.family,
    serifIsSans: window.__card.styles.HEAD_STYLES.sans.family
                 === window.__card.styles.HEAD_STYLES.serif.family,
    styles: ['headline', 'quote', 'text', 'meme'],
  }));
  ok(boot.brand === 'jenna-sheinelle' && /neulis-neue/.test(boot.family),
     `the brand record reaches the canvas -> ${boot.brand}, ${boot.family}`);

  // THE TEXT CARD TAKES THE BRAND'S OWN DISPLAY SPEC. It starts on the
  // 'serif' entry, which carries Libre Bodoni's weight and tracking; a brand
  // that sets everything in one family has no serif to choose and was
  // drawing its text headline at Bold 700 against the Black its record
  // names, with no control able to move it.
  await load('text');
  const th = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'textHead');
    return { weight: b.st.weight, family: b.st.family };
  });
  ok(th.weight === 900 && /neulis-neue/.test(th.family),
     `the text card's headline is the brand's Black -> ${th.weight}, ${th.family}`);

  for (const st of boot.styles) {
    await load(st);
    const r = await page.evaluate(() => ({
      style: window.__card.cardStyle(),
      blocks: window.__card.layout().blocks.length,
    }));
    ok(r.style === st && r.blocks > 0, `${st} renders -> ${r.blocks} blocks`);
  }

  /* ---- THE TYPE: the sheet's own sizes, weights and line breaks ---- */

  await load('headline');
  const head = await page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'headline');
    return { size: b.size, lines: b.lines, weight: b.st.weight,
             at65: b.st.weightAt ? b.st.weightAt(65) : null,
             at90: b.st.weightAt ? b.st.weightAt(90) : null };
  });
  // The sheet names Black at 90 for a standard headline and Bold at 65 for a
  // long one, so the weight TRAVELS with the swept size -- which the TODAY
  // card does not do.
  ok(head.at90 === 900 && head.at65 === 700,
     `the headline's weight travels with its size -> 90:${head.at90} 65:${head.at65}`);
  // The template copy is the sheet's own, and the sheet sets it in four
  // lines at 65. This is the check that says the SPACING is right: with the
  // TODAY word space on this face the same copy takes five.
  ok(head.size === 65 && head.lines.length === 4,
     `and the sheet's own copy sets in four lines at 65 -> ${head.lines.length} at ${head.size}`);
  ok(head.lines[0] === 'Use Neulis Neue Bold at 65pt'
     && head.lines[3] === 'Within Four Lines Maximum',
     `word for word, the breaks the sheet makes -> "${head.lines[0]}" … "${head.lines[3]}"`);

  await load('quote');
  const q = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'quote');
    return { size: b.size, min: window.__card.styles.QUOTE.min,
             at90: b.st.weightAt ? b.st.weightAt(90) : null };
  });
  // The sheet floors a long quote at 60 and sets a short one in Extra Bold.
  ok(q.min === 60 && q.size === 60,
     `a long quote floors at 60, not the TODAY card's 65 -> ${q.size}`);
  ok(q.at90 === 800, `and a short one is Extra Bold -> ${q.at90}`);

  /* ---- THE FACES THE KIT ACTUALLY SERVES ---- */

  // Reported, never guessed. document.fonts.check() is not an answer here:
  // measured, it returns true for 900 when the kit serves only 400 and 700,
  // because CSS always finds a nearest face. The engine reads the registry.
  const faces = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    const w = (wt) => {
      c.font = `${wt} 100px 'neulis-neue'`;
      c.letterSpacing = '0px';
      return +c.measureText('Standard Headlines').width.toFixed(1);
    };
    const adv = {};
    [300, 400, 700, 800, 900].forEach((x) => { adv[x] = w(x); });
    return { missing: window.__card.fontsMissing(), adv };
  });
  // The kit was republished with Light 300, Extra Bold 800 and Black 900
  // added, so NOTHING may be missing now -- and this must stay an equality,
  // because a kit silently republished without a weight is exactly the
  // failure the registry read exists to catch.
  ok(faces.missing.length === 0,
     `every weight the design asks for is served -> `
     + `${faces.missing.length ? faces.missing.join(', ') : 'none missing'}`);
  // Declared is not the same as DISTINCT: five declarations pointing at two
  // files would collapse here, which is what the advances prove they do not.
  ok(new Set(Object.values(faces.adv)).size === 5,
     `and all five weights are their own face -> `
     + Object.entries(faces.adv).map(([w, v]) => `${w}:${v}`).join(' '));

  /* ---- THE GRADIENT: the sheet's own ramp, in the sheet's own colours ---- */

  await load('headline');
  const g = await page.evaluate(() => ({
    swatches: window.__card.swatches.map((s) => s.key),
    colour: window.__card.gradientColour(),
  }));
  ok(g.swatches.join() === 'orange,red,rose,plum',
     `four approved colours and no others -> ${g.swatches.join(', ')}`);
  ok(near(g.colour, ROSE, 2), `the default is Rose, pure -> rgb(${g.colour.join(',')})`);

  // The sheet: flat ground at y700, the PURE swatch by y1100, and the last
  // 400px of the card that colour unbroken. A ramp that merely tended
  // toward the colour would fail the second of these.
  ok(near(await px(60, 700), GROUND, 3), 'the ground is untouched at y700');
  for (const y of [1100, 1300, 1450]) {
    ok(near(await px(60, y), ROSE, 3), `and the foot is the pure swatch at y${y}`);
  }

  // Choosing a swatch changes the scrim and nothing else.
  await page.evaluate(() => document.querySelector('[data-swatch="plum"]').click());
  await page.waitForTimeout(400);
  const plum = await px(60, 1450);
  ok(near(plum, [115, 74, 112], 4), `a swatch changes the scrim -> rgb(${plum.join(',')})`);
  ok(near(await px(60, 700), GROUND, 3), 'and leaves the ground exactly where it was');
  await page.evaluate(() => document.querySelector('[data-swatch="rose"]').click());
  await page.waitForTimeout(300);

  /* ---- THE LOCKUP SITS OPPOSITE THE TYPE ---- */

  // Measured on the sheet: ink y 55..144 with the copy at the foot, and
  // y 1366..1455 with the copy at the head. It is DERIVED from Place, so
  // there is no control to get out of step with it.
  const logoAt = async (v) => {
    await page.evaluate((p) => {
      const st = window.__card.getState();
      st.align = { ...st.align, v: p };
      window.__card.setState(st);
    }, v);
    await page.waitForTimeout(400);
    return page.evaluate(() => window.__card.logoDrawRect());
  };
  const low = await logoAt('original');
  const high = await logoAt('top');
  ok(low.y0 < 120 && low.y1 < 200,
     `copy at the foot puts the mark at the head -> y ${low.y0}..${low.y1} (sheet 55..144)`);
  ok(high.y0 > 1300 && high.y1 > 1400,
     `copy at the head puts it at the foot -> y ${high.y0}..${high.y1} (sheet 1366..1455)`);
  ok(Math.abs((low.x0 + low.x1) / 2 - 600) < 2 && Math.round(low.x1 - low.x0) === 203,
     `centred on the card's own axis at the sheet's width -> `
     + `${Math.round(low.x1 - low.x0)}px, centre ${(low.x0 + low.x1) / 2}`);
  // The RESERVED box never moves: the type is composed against it, and both
  // brands set their copy in the same place. Threading the painted position
  // through the layout builders instead put the quote card's whole stack
  // above the top edge of the canvas.
  const reserved = await page.evaluate(() => window.__card.logoRect());
  ok(reserved.y0 > 1300, `while the box the type is composed against stays at the foot -> ${reserved.y0}`);

  /* ---- THE TEXT CARD'S MARK FOLLOWS ITS OWN PLACE, AND NEVER align.v ---- */

  // THE BUG THIS PINS. A text card is anchored at the HEAD and says where
  // its block sits with `textPlace`; `align.v` never leaves 'original'
  // there, which means "type at the foot". So logoDrawTop() sent the mark to
  // the HEAD on every text card this brand made, while the copy went on
  // being built from the head as well -- measured before the fix, the mark
  // inked y49..142 and the copy started at y100, a 42px overlap at every
  // placement, and `text` was the only one of the four styles that collided.
  await load('text');
  const placed = {};
  for (const p of ['top', 'center', 'bottom']) {
    await page.evaluate((v) => window.__card.setTextPlace(v), p);
    await page.waitForTimeout(400);
    placed[p] = await page.evaluate(() => {
      const l = window.__card.layout();
      const m = window.__card.logoMarkRect();
      const atHead = m.y0 < window.__card.geom.H / 2;
      const g = window.__card.geom;
      // The floor of the band, read the way the engine reads it: the mark's
      // clearance when the mark is at the foot, the card's own bottom margin
      // when it has moved to the head.
      const floor = atHead ? g.H - g.SAFE_TOP : m.y0 - g.TEXT_LOGO_CLEAR;
      return { markY0: Math.round(m.y0), markY1: Math.round(m.y1), atHead,
               firstInk: Math.round(l.top), lastInk: Math.round(l.bottomInk),
               rawTop: Math.round(l.rawTop), alignV: window.__card.getState().align.v,
               clipped: !!(l.hidden && l.hidden.lines),
               band: Math.round(floor - l.rawTop) };
    });
  }
  for (const [p, r] of Object.entries(placed)) {
    // The one assertion the whole fix is for: the copy and the artwork never
    // share a pixel, whichever end each of them is at.
    const clear = r.atHead ? r.firstInk - r.markY1 : r.markY0 - r.lastInk;
    ok(clear > 0,
       `${p}: the copy never runs through the mark -> ${clear}px of air `
       + `(mark ${r.markY0}..${r.markY1}, copy ${r.firstInk}..${r.lastInk})`);
  }
  ok(!placed.top.atHead && !placed.center.atHead && placed.bottom.atHead,
     'the mark takes the end the block is NOT at: foot for Top and Center, '
     + `head for Bottom -> ${placed.top.markY0} / ${placed.center.markY0} / ${placed.bottom.markY0}`);
  ok(['top', 'center', 'bottom'].every((p) => placed[p].alignV === 'original'),
     'and it reads textPlace, never align.v, which never leaves "original"');
  ok(placed.top.rawTop === 100 && placed.center.rawTop === 100
     && placed.bottom.rawTop === 242,
     'the stack is built from the head of its BAND, which moves with the mark '
     + `-> ${placed.top.rawTop} / ${placed.center.rawTop} / ${placed.bottom.rawTop}`);
  // PLACE MOVES THE ROOM, IT NEVER RESIZES IT. Both bands are 1158 tall --
  // 100..1258 with the mark at the foot, 242..1400 with it at the head --
  // because SAFE_TOP and TEXT_LOGO_CLEAR are the same number and the mark
  // keeps the same margin at either end. That is what says no copy can fit
  // at one placement and fail at another.
  ok(placed.top.band === placed.bottom.band && placed.top.band === 1158,
     `the band is a MIRROR, not a resize -> ${placed.top.band} with the mark at `
     + `the foot, ${placed.bottom.band} with it at the head`);
  ok(['top', 'center', 'bottom'].every((p) => !placed[p].clipped),
     'and the default card loses no line at any placement');

  // AND THE PIXELS HAVE TO AGREE WITH THE LAYOUT, which is the assertion
  // that would have caught the second half of this fault and the layout
  // checks above would not. `drawLines()` carries a floor of its OWN --
  // `logoRect().y0`, there to protect the artwork -- and its comment said
  // it "cannot reach the composed cards". It could, the moment the band
  // could run past it: a Bottom-placed card was drawn 42px short, losing
  // its last line, while the layout reported nothing hidden and every
  // assertion above passed. So the card is read off the CANVAS: the lowest
  // inked row must be where the layout said the copy ends.
  const drawn = await page.evaluate(async () => {
    const api = window.__card;
    const cv = document.getElementById('canvas');
    const ctx = cv.getContext('2d');
    const out = {};
    for (const p of ['top', 'center', 'bottom']) {
      api.setTextPlace(p);
      await new Promise((r) => setTimeout(r, 400));
      const l = api.layout();
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      // THE LOCKUP IS EXCLUDED BY ITS OWN RECT, not by its colour. This read
      // "the lockup is white, so look for DARK pixels only" and that held
      // exactly as long as this brand had one mark: the full-colour lockup
      // sets "Sheinelle" in a plum around rgb(115,74,112), every channel of
      // which is under 120, so the scan found the artwork and reported the
      // copy ending at 1449. `logoMarkRect()` is the ONE place the drawn box
      // is computed and the draw itself reads it, so excluding that box is
      // both correct and incapable of drifting from what was painted.
      const m = api.logoMarkRect();
      const inMark = (x, y) => x >= m.x0 - 2 && x <= m.x1 + 2
                            && y >= m.y0 - 2 && y <= m.y1 + 2;
      let low = -1;
      for (let y = cv.height - 1; y >= 0 && low < 0; y--) {
        for (let x = 0; x < cv.width; x += 2) {
          if (inMark(x, y)) continue;
          const i = (y * cv.width + x) * 4;
          if (d[i] < 120 && d[i + 1] < 120 && d[i + 2] < 120) { low = y; break; }
        }
      }
      out[p] = { low, says: Math.round(l.bottomInk) };
    }
    api.setTextPlace('top');
    await new Promise((r) => setTimeout(r, 300));
    return out;
  });
  for (const [p, r] of Object.entries(drawn)) {
    ok(Math.abs(r.low - r.says) <= 6,
       `${p}: the drawn copy ends where the layout says it does -> `
       + `lowest ink ${r.low} against ${r.says}`);
  }

  // ON SCREEN, not merely in the markup. The group lives inside the text
  // panel, which every other style hides, and it is the WORKSPACE that
  // shows a panel -- setState alone leaves panelText hidden -- so the style
  // is driven through the same control a writer clicks.
  const hasPlace = await page.evaluate(async () => {
    window.__carousel.setStyle('text');
    await new Promise((r) => setTimeout(r, 220));
    // AND ON THE TAB IT LIVES ON. The panel is three tabs now, so a control
    // the card has may not be the one DRAWN -- Place is on Text. Opening it
    // is what makes "on screen, not merely in the markup" still mean that.
    if (window.__inspector) window.__inspector.reveal('#textPlaceY');
    await new Promise((r) => setTimeout(r, 200));
    const g = document.getElementById('textPlaceY');
    return { there: !!g && g.getBoundingClientRect().width > 0,
             label: (document.getElementById('textPlaceLabel') || {}).textContent,
             buttons: g ? [...g.children].map((b) => b.textContent.trim()) : [] };
  });
  ok(hasPlace.there && hasPlace.buttons.join() === 'Top,Center,Bottom',
     `this page carries the same Place control as TODAY -> ${hasPlace.buttons.join(' / ')}`);

  /* ---- AND THE HEADLINE AND QUOTE CARDS CLOSE THE SAME EMPTY BOX ---- */

  // The text card got its band when the mark learned to move; these two did
  // not, and went on walking up from `logoRect().y0` -- the reserved box at
  // the FOOT, which on a Bottom-placed card of this brand is EMPTY. Measured
  // before the fix: the headline's dek inked to 1282 and the quote's caption
  // to 1313 of 1500, leaving 218px and 187px of nothing underneath. The hole
  // is deeper here than it would be on any other brand because this mark is
  // 93px tall where TODAY's is 34.
  //
  // READ OFF THE CANVAS, for the reason the text card's own scan records: a
  // layout that says nothing is hidden is not a card that drew everything.
  // `drawLines()` keeps a floor at `logoRect().y0` to protect the artwork,
  // so moving the stack past it without moving the floor drops the last
  // block entirely while every layout assertion still passes -- which is
  // exactly how the text card shipped broken once.
  //
  // THE DETECTOR IS NEAR-WHITE AND NOT DARK. The text card's scan looks for
  // dark pixels because its copy is charcoal; these two set WHITE type over
  // the scrim, so the same scan would find nothing at all and pass vacuously.
  // The lockup is excluded by `logoMarkRect()`, the one place the drawn box
  // is computed and what the draw itself reads.
  const FLOOR = 1400;            // H - SAFE_TOP, textBand()'s own floor
  for (const style of ['headline', 'quote']) {
    const seen = await page.evaluate(async (s) => {
      const api = window.__card;
      window.__carousel.setStyle(s);
      await new Promise((r) => setTimeout(r, 700));
      const cv = document.getElementById('canvas');
      const c2 = cv.getContext('2d');
      const out = {};
      for (const v of ['original', 'top', 'center']) {
        api.setAlign(null, v);
        await new Promise((r) => setTimeout(r, 450));
        const l = api.layout();
        const d = c2.getImageData(0, 0, cv.width, cv.height).data;
        const m = api.logoMarkRect();
        const inMark = (x, y) => x >= m.x0 - 3 && x <= m.x1 + 3
                              && y >= m.y0 - 3 && y <= m.y1 + 3;
        const white = (i) => d[i] > 243 && d[i + 1] > 243 && d[i + 2] > 243;
        let low = -1, high = -1;
        for (let y = cv.height - 1; y >= 0 && low < 0; y--) {
          for (let x = 0; x < cv.width; x += 2) {
            if (!inMark(x, y) && white((y * cv.width + x) * 4)) { low = y; break; }
          }
        }
        for (let y = 0; y < cv.height && high < 0; y++) {
          for (let x = 0; x < cv.width; x += 2) {
            if (!inMark(x, y) && white((y * cv.width + x) * 4)) { high = y; break; }
          }
        }
        out[v] = { low, high, says: Math.round(l.bottomInk), size: l.size,
                   markY0: Math.round(m.y0), alignV: api.align.v };
      }
      api.setAlign(null, 'original');
      await new Promise((r) => setTimeout(r, 300));
      return out;
    }, style);

    // THE PIXELS AND THE LAYOUT AGREE, at every placement. This is the half
    // that bites: revert the draw floor and the Bottom row reports its ink
    // ~120px above what the layout claims, because the last block was never
    // painted.
    for (const [v, r] of Object.entries(seen)) {
      ok(Math.abs(r.low - r.says) <= 6,
         `${style} ${v}: the drawn copy ends where the layout says -> `
         + `lowest ink ${r.low} against ${r.says}`);
    }
    // AND BOTTOM USES THE ROOM. One floor for all four styles on this brand,
    // so a writer moving between them sees one composition.
    ok(Math.abs(seen.original.says - FLOOR) <= 1,
       `${style}: a Bottom-placed card composes against the card's own floor `
       + `-> ink bottom ${seen.original.says} against ${FLOOR}`);
    ok(seen.original.markY0 < 200 && seen.top.markY0 > 1200 && seen.center.markY0 > 1200,
       `${style}: and it is only Bottom that moves the mark -> `
       + `${seen.original.markY0} / ${seen.top.markY0} / ${seen.center.markY0}`);
    // TOP AND CENTRE ARE UNTOUCHED TO THE PIXEL, which is what says the
    // change is scoped to the mark having actually left its box rather than
    // to the brand or to the style. These are the before-figures, measured.
    const WAS = { headline: { top: [101, 536], center: [474, 909] },
                  quote:    { top: [101, 439], center: [538, 876] } }[style];
    for (const v of ['top', 'center']) {
      ok(seen[v].high === WAS[v][0] && seen[v].low === WAS[v][1],
         `${style} ${v}: unmoved, to the pixel -> ink ${seen[v].high}..${seen[v].low} `
         + `against ${WAS[v][0]}..${WAS[v][1]}`);
    }
    ok(seen.original.size === seen.top.size && seen.top.size === seen.center.size,
       `${style}: and the sweep picks the same size at every placement -> ${seen.original.size}`);
  }
  await page.evaluate(() => window.__carousel.setStyle('headline'));

  // THE TODAY CARDS CANNOT SEE ANY OF IT, measured the same way rather than
  // reasoned about: that brand never moves its mark, so `logoMoved()` is
  // false and every expression is the literal it replaced.
  const todayPg = await ctx.newPage();
  await todayPg.goto(TODAY, { waitUntil: 'networkidle' });
  await todayPg.waitForFunction(() => window.__card && window.__card.exportURL, { timeout: 25000 });
  await todayPg.waitForTimeout(1200);
  const todayInk = await todayPg.evaluate(async () => {
    const api = window.__card;
    const out = {};
    for (const s of ['headline', 'quote']) {
      window.__carousel.setStyle(s);
      await new Promise((r) => setTimeout(r, 650));
      api.setAlign(null, 'original');
      await new Promise((r) => setTimeout(r, 400));
      const l = api.layout();
      out[s] = { bot: Math.round(l.bottomInk), mark: Math.round(api.logoMarkRect().y0) };
    }
    return out;
  });
  await todayPg.close();
  ok(todayInk.headline.bot === 1342 && todayInk.quote.bot === 1374,
     'the TODAY cards are untouched: their mark never leaves its box -> '
     + `headline ${todayInk.headline.bot}, quote ${todayInk.quote.bot}`);
  ok(todayInk.headline.mark === 1417 && todayInk.quote.mark === 1417,
     `and their lockup stays at the foot -> ${todayInk.headline.mark}`);

  /* ---- TWO LOCKUPS, SO THE CHOICE IS SHOWN; ONE FAMILY, SO NO FONT ---- */

  // This read `hidden.logo === true` until the full-colour mark was
  // supplied, on the grounds that a colour choice with one answer can only
  // make the card wrong. That reasoning is unchanged and the guard is still
  // in `app.js`; what changed is the DATA -- this brand ships two marks now,
  // so the row builds itself and no markup was touched to get it. The FONT
  // row is still hidden: everything here is still set in Neulis Neue.
  // The lockup is on the Elements tab; the font row's own point is that it
  // is HIDDEN, which the tab filter cannot fake either way.
  await page.evaluate(() => (window.__inspector
    ? window.__inspector.reveal('.ctl-logo') : null));
  await page.waitForTimeout(200);
  const row = await page.evaluate(() => ({
    logoHidden: (document.querySelector('.ctl-logo') || {}).hidden,
    logoWide: (document.querySelector('.ctl-logo') || { getBoundingClientRect: () => ({ width: 0 }) })
      .getBoundingClientRect().width > 0,
    font: (document.querySelector('.ctl-font') || {}).hidden,
    chips: [...document.querySelectorAll('.logo-pick')].map((b) => ({
      key: b.dataset.logo, title: b.title,
      bg: getComputedStyle(b).backgroundColor,
    })),
  }));
  ok(row.logoHidden !== true && row.logoWide && row.font === true && boot.serifIsSans,
     'the lockup choice is shown and the font choice, with one answer, is not');
  ok(row.chips.map((c) => c.key).join() === 'white,colour',
     `two chips, in the brand record's own order -> ${row.chips.map((c) => c.key).join(', ')}`);
  // EACH CHIP ON THE BACKDROP THAT SHOWS IT, which is the row's whole job:
  // charcoal behind the white mark, white behind the rose-and-orange one.
  ok(row.chips[0].bg === 'rgb(54, 59, 67)' && row.chips[1].bg === 'rgb(255, 255, 255)',
     `each preview on a backdrop that shows it -> ${row.chips.map((c) => c.bg).join(' / ')}`);
  // A BRAND NAMES ITS OWN MARK. Without `logoName` these would read
  // "Colour TODAY logo" on a page whose lockup is not the TODAY one.
  ok(row.chips.every((c) => /Jenna & Sheinelle logo$/.test(c.title)),
     `the chips are named for this brand -> "${row.chips[1].title}"`);

  /* ---- THE GRADIENT'S PALETTE AGAIN, AS FLAT GROUNDS ---- */

  // The TODAY workspace draws six supplied 1200x1500 JPEGs here; this brand
  // has no such artwork and declares its four approved gradient swatches as
  // `hex` instead. `tests/card-background.js` §11 proves the MECHANISM -- that
  // each is drawn as a flat fill with nothing to fetch; what is brand-specific,
  // and what is checked here, is that the palette is the gradient's own and
  // that the automatic contrast these grounds trigger gives THIS brand's
  // recorded answer.
  await load('headline');
  const bgRow = await page.evaluate(() => ({
    chips: [...document.querySelectorAll('.bg-swatch')].map((b) => ({
      k: b.dataset.bg, bg: getComputedStyle(b).backgroundColor,
      img: getComputedStyle(b).backgroundImage, title: b.title,
    })),
    recs: window.__card.BACKGROUNDS.map((b) => `${b.key}:${b.hex}`),
    sw: window.__card.swatches.map((s) => `${s.key}:${s.hex}`),
  }));
  ok(bgRow.chips.map((c) => c.k).join() === 'none,orange,red,rose,plum',
     `five chips, None first -> ${bgRow.chips.map((c) => c.k).join(', ')}`);
  // THE CHIP IS THE COLOUR, with no preview asset behind it: `--bg-swatch`
  // already took a bare colour, which the None chip has always proved, so the
  // stylesheet needed no rule for this.
  ok(bgRow.chips.slice(1).every((c) => c.img === 'none')
     && bgRow.chips[1].bg === 'rgb(234, 111, 48)'
     && bgRow.chips[4].bg === 'rgb(115, 74, 112)',
     `each chip IS its colour, not an image -> ${bgRow.chips[1].bg} / ${bgRow.chips[4].bg}`);
  ok(bgRow.recs.join() === bgRow.sw.join(),
     `the grounds are the gradient's own palette -> ${bgRow.sw.join(' ')}`);

  // THE TYPE PICKS ITSELF, AND IT IS READ OFF THE CANVAS. Measured with the
  // engine's own contrast() over these flat fills: charcoal wins on Orange
  // (3.66 against white's 3.08) and white on Red, Rose and Plum -- which is
  // EXACTLY what this brand's `memeBoxes` note already records of the same
  // four colours, so the shared automatic rule gives the brand's own answer
  // rather than a new one. The ink is counted as drawn pixels either side of
  // the ground's own luminance, with the lockup's box excluded: that mark is
  // white artwork and would vote in every count.
  const grounds = await page.evaluate(async () => {
    const out = [];
    for (const b of window.__card.BACKGROUNDS) {
      window.__card.setBg(b.key);
      await new Promise((s) => setTimeout(s, 110));
      await new Promise((s) => requestAnimationFrame(() => s()));
      const m = window.__card.logoMarkRect();
      const d = document.getElementById('canvas').getContext('2d')
        .getImageData(0, 0, 1200, 1500).data;
      const g = [1, 3, 5].map((i) => parseInt(b.hex.slice(i, i + 2), 16));
      const lum = (r, gr, bl) => 0.2126 * r + 0.7152 * gr + 0.0722 * bl;
      const base = lum(g[0], g[1], g[2]);
      let light = 0, dark = 0, mark = 0;
      for (let y = 0; y < 1500; y += 2) for (let x = 0; x < 1200; x += 2) {
        const i = (y * 1200 + x) * 4;
        const r = d[i], gr = d[i + 1], bl = d[i + 2];
        if (Math.abs(r - g[0]) < 24 && Math.abs(gr - g[1]) < 24 && Math.abs(bl - g[2]) < 24) continue;
        if (x >= m.x0 - 2 && x <= m.x1 + 2 && y >= m.y0 - 2 && y <= m.y1 + 2) {
          // WHICH MARK WAS DRAWN, by its own ink: the white artwork is pure
          // white over all 37,659 of its inked pixels and the colour one holds
          // NO white at all. Saturation will not serve here -- over a
          // saturated ground the white mark's antialiased edge reads 162-189,
          // which is the colour mark's own range.
          if (r >= 240 && gr >= 240 && bl >= 240
              && Math.max(r, gr, bl) - Math.min(r, gr, bl) < 12) mark++;
          continue;
        }
        if (lum(r, gr, bl) > base) light++; else dark++;
      }
      out.push({ key: b.key, drawn: light > dark ? 'light' : 'dark', light, dark,
                 ink: window.__card.inkResolved(), logo: window.__card.logoResolved(),
                 markWhite: mark });
    }
    window.__card.setBg(null);
    await new Promise((s) => setTimeout(s, 120));
    return out;
  });
  const inkOf = (k) => grounds.find((g) => g.key === k);
  ok(inkOf('orange').ink === '#363b43' && inkOf('orange').drawn === 'dark',
     `Orange is the one ground that takes charcoal -> resolved ${inkOf('orange').ink}, `
     + `drawn ${inkOf('orange').dark} dark against ${inkOf('orange').light} light`);
  ok(['red', 'rose', 'plum'].every((k) => inkOf(k).ink === '#ffffff' && inkOf(k).drawn === 'light'),
     `the three darker grounds take white -> `
     + ['red', 'rose', 'plum'].map((k) => `${k} ${inkOf(k).drawn}`).join(', '));

  // AND THE LOCKUP STAYS WHITE ON ALL FOUR. White clears the 3:1 bar on every
  // one (3.08 to 7.14), so `judgeLogo()`'s "flip only when white cannot be
  // read" never fires -- which is checked on the PIXELS and not on the state.
  // The separation is wide and was measured both ways with each mark pinned
  // in turn: reading EVERY pixel of the box, the white artwork draws 2,895 to
  // 3,459 near-white ones on each of these grounds and the colour mark draws
  // EXACTLY ZERO, its brightest pixel reaching only 131-134. The scan below
  // steps 2 in each axis, so it sees a quarter of those -- 740 to 771 against
  // nothing at all.
  ok(grounds.every((g) => g.logo === 'white' && g.markWhite > 300),
     `the mark stays white on all four -> `
     + grounds.map((g) => `${g.key} ${g.markWhite}`).join(', ') + ' white pixels drawn');

  // THE TEXT CARD IS THE CASE THAT MATTERS, because with no background it
  // takes the COLOUR mark by `logoFallback()` -- the one default card the
  // second lockup moved. On a chosen ground `judgeLogo()` runs and correctly
  // overrides that: measured, the colour mark reads 1.15-1.68 on these four
  // against white's 3.08-7.14.
  await load('text');
  const textBg = await page.evaluate(async () => {
    const bare = window.__card.logoResolved();
    const on = [];
    for (const b of window.__card.BACKGROUNDS) {
      window.__card.setBg(b.key);
      await new Promise((s) => setTimeout(s, 110));
      const l = window.__card.layout();
      on.push(`${b.key}:${window.__card.logoResolved()}:${l.hidden && l.hidden.lines ? 'clipped' : 'whole'}`);
    }
    window.__card.setBg(null);
    await new Promise((s) => setTimeout(s, 120));
    return { bare, on };
  });
  ok(textBg.bare === 'colour' && textBg.on.every((s) => /:white:whole$/.test(s)),
     `a text card takes the colour mark bare and white on a ground, losing no copy -> `
     + `${textBg.bare} -> ${textBg.on.join(' ')}`);

  /* ---- THE MEME CAPTION BOXES, AND THE INK THAT ANSWERS THEM ---- */

  await load('meme');
  const meme = await page.evaluate(() => {
    const boxes = window.__card.meme.spec.boxes;
    // Set each panel's caption to a different fill and read back what the
    // card decided to set the words in.
    const out = [];
    boxes.forEach((b, i) => {
      // Cap 4 is the CENTRE caption, which is the one a four-panel card
      // shows; setting cap 0 would change a caption this arrangement is
      // not drawing, and read the ink of a block that never changed.
      window.__card.meme.setCap(4, { box: b.key });
      const blk = window.__card.layout().blocks.find((x) => x.ink === 'meme');
      out.push({ box: b.key, hex: b.hex, ink: blk ? blk.inkHex : null });
    });
    return { keys: boxes.map((b) => b.key), out };
  });
  ok(meme.keys.join() === 'white,orange,red,rose,plum',
     `white plus the four brand colours, per panel -> ${meme.keys.join(', ')}`);
  const inks = meme.out.filter((o) => o.ink);
  ok(inks.length > 0 && inks.every((o) => o.ink === '#ffffff' || o.ink === '#363b43'),
     `each fill takes charcoal or white by measured contrast -> `
     + inks.map((o) => `${o.box}:${o.ink}`).join(' '));

  /* ---- ITS OWN DRAWER, AND THE EXPORT WAITS FOR THE FACES ---- */

  const drawer = await page.evaluate(() => window.__brand.store);
  ok(drawer === 'jenna-sheinelle',
     `a Jenna & Sheinelle series is kept apart from a Builder one -> ${drawer}`);

  // Export immediately, with no settling time at all: the handler must wait
  // on the kit itself rather than on the writer being slow.
  await page.goto(JS, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('exportBtn'));
  await page.click('#exportBtn');
  const dl = page.waitForEvent('download', { timeout: 15000 });
  await page.click('#downloadBtn');
  const file = await dl;
  const ready = await page.evaluate(() => !!window.__card && document.fonts.check("700 100px 'neulis-neue'"));
  ok(!!file.suggestedFilename() && ready,
     `an export taken at once still waits for the faces -> ${file.suggestedFilename()}`);

  /* ---- AND THE TODAY WORKSPACE CANNOT SEE ANY OF IT ---- */

  await open(TODAY);
  const today = await page.evaluate(() => ({
    brand: window.__card.brand.key || null,
    family: window.__card.styles.HEAD_STYLES.sans.family,
    swatches: window.__card.swatches,
    logos: [...document.querySelectorAll('#logoRow button, #logoRow input')].length,
    boxes: window.__card.meme.spec.boxes.map((b) => b.key),
    drawer: (window.__brand && window.__brand.store) || 'carousel-builder',
    typekit: [...document.styleSheets].some((s) => (s.href || '').includes('typekit')),
  }));
  ok(!today.brand && /Source Sans 3 Canvas/.test(today.family),
     `the Builder has no brand record and is set in its own face -> ${today.family}`);
  ok(today.swatches === null, 'no swatch control, so its gradient is the one approved colour');
  ok(today.boxes.join() === 'white,yellow',
     `its meme boxes are untouched -> ${today.boxes.join(', ')}`);
  ok(today.drawer === 'carousel-builder', `and its own drawer -> ${today.drawer}`);
  ok(today.typekit === false, 'and the kit is nowhere on the page');

  ok(errs.length === 0, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
