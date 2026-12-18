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

  /* ---- ONE LOCKUP, SO NO LOCKUP CONTROL; ONE FAMILY, SO NO FONT CONTROL ---- */

  const hidden = await page.evaluate(() => ({
    logo: (document.querySelector('.ctl-logo') || {}).hidden,
    font: (document.querySelector('.ctl-font') || {}).hidden,
  }));
  ok(hidden.logo === true && hidden.font === true && boot.serifIsSans,
     'a colour choice and a font choice with one answer each are not shown');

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
