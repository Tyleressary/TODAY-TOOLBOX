// The Cooking Club Recipe card: the measured composition, the ingredient
// columns, the two forms of fraction, the dividers, the rise-then-shrink
// fitting, two columns, and continuing an overflow onto a new card.
//
// Read off the RENDERED CANVAS wherever it can be. A layout object agreeing
// with itself proves nothing about a design brief whose words are "a
// consistent measurement column", "align beneath the description" and "a
// standalone fraction should not appear noticeably smaller".
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;
const S = (heading, rows) => ({ heading, rows: rows.map(([qty, text]) => ({ qty, text })) });
// rows long enough to force wrapping, for the fitting checks
const big = (heading, n, reps) => S(heading, Array.from({ length: n }, (_, i) =>
  [String(i + 1), `${'tablespoons of a long ingredient '.repeat(reps)}number ${i + 1}`]));

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__food && window.__food.ready(), { timeout: 20000 });
  await page.evaluate(() => window.__carousel.setStyle('recipe'));
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    window.T = {
      px: (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
      box: (x0, y0, x1, y1) => {
        x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
        x1 = Math.min(1200, Math.round(x1)); y1 = Math.min(1500, Math.round(y1));
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        const w = x1 - x0;
        let ax = 1e9, ay = 1e9, bx = -1, by = -1;
        for (let y = 0; y < y1 - y0; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (d[i] < 140 && d[i + 1] < 145 && d[i + 2] < 155) {
              if (x < ax) ax = x; if (x > bx) bx = x;
              if (y < ay) ay = y; if (y > by) by = y;
            }
          }
        }
        return bx < 0 ? null : { x0: ax + x0, y0: ay + y0, x1: bx + x0, y1: by + y0,
                                 w: bx - ax + 1, h: by - ay + 1 };
      },
      lowestInk: (tri) => {
        const d = g.getImageData(0, 0, 1200, 1500).data;
        let low = -1, inCorner = 0;
        for (let y = 0; y < 1500; y++) {
          for (let x = 0; x < 1200; x++) {
            const i = (y * 1200 + x) * 4;
            if (!(d[i] < 120 && d[i + 1] < 125 && d[i + 2] < 135)) continue;
            if (y > low) low = y;
            if (x + y < tri) inCorner++;
          }
        }
        return { low, inCorner };
      },
      measure: (text, weight, size) => {
        const c = document.createElement('canvas').getContext('2d');
        c.font = `${weight} ${size}px 'Source Sans 3 Canvas'`;
        const m = c.measureText(text);
        return { ink: m.actualBoundingBoxLeft + m.actualBoundingBoxRight };
      },
    };
  });

  const T = (fn, ...a) => page.evaluate(({ fn, a }) => window.T[fn](...a), { fn, a });
  const L = () => page.evaluate(() => {
    const l = window.__food.recipe.layout();
    return { row: l.row, head: l.head, titleSize: l.titleSize, top: l.top, columns: l.columns,
             left: l.left, fits: l.fits, title: l.title, titleBase: l.titleBase,
             margin: l.margin, measure: l.measure, gutter: l.gutter, floor: l.floor,
             bottom: l.bottom,
             rules: l.rules.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y),
                                          w: Math.round(r.w), h: r.h })),
             lines: l.lines.map((x) => ({ kind: x.kind, text: x.text, x: Math.round(x.x),
                                          baseline: Math.round(x.baseline), size: x.size,
                                          qty: x.qty, qtyX: x.qtyX })) };
  });
  const geom = await page.evaluate(() => window.__food.recipe.geom);
  const set = async (sections, after) => {
    await page.evaluate(({ s }) => window.__food.recipe.setRecipe(s), { s: sections });
    if (after) await page.evaluate(after);
    await page.waitForTimeout(240);
    return L();
  };

  /* ---- the composition ---- */

  let l = await L();
  const bg = await T('px', 60, 1200);
  ok(near(bg[0], 255, 3) && near(bg[1], 246, 3) && near(bg[2], 234, 3),
     `the card is always the brand's cream -> rgb(${bg}), and there is no control to change it`);

  const titleBox = await T('box', 0, 150, 1200, 420);
  ok(near(titleBox.x0, geom.MARGIN_X, 2),
     `the title inks on the Social templates' own 100px margin -> ${titleBox.x0}`);
  ok(near(titleBox.y0, geom.TOP_DEFAULT, 3),
     `and starts at the mockup's top -> ${titleBox.y0} against ${geom.TOP_DEFAULT}`);
  const titleWant = await T('measure', 'Ingredients', 900, 90);
  ok(near(titleBox.w, titleWant.ink, 4) && l.titleSize === 90,
     `set in Black at 90, which the mockup's own "Ingredients" solves to -> inks `
     + `${titleBox.w} against ${titleWant.ink.toFixed(0)}`);
  ok(geom.MEASURE === 1000 && l.measure === 1000,
     `the measure is the 1000px box the Carousel's Text card sets copy in -> ${l.measure}`);

  const heads = l.lines.filter((x) => x.kind === 'head');
  const headInk = [];
  for (const h of heads) {
    const b = await T('box', geom.MARGIN_X - 14, h.baseline - 46, geom.MARGIN_X + 40, h.baseline + 4);
    headInk.push(b && b.x0);
  }
  ok(heads.length === 3 && l.head === 52 && headInk.every((x) => near(x, geom.MARGIN_X, 2)),
     `the headings are Bold 52, inking on the same margin -> ${headInk.join(', ')}`);

  /* ---- the measurement column ---- */

  const descX = [...new Set(l.lines.filter((x) => x.kind !== 'head').map((x) => x.x))];
  ok(descX.length === 1,
     `every description starts at one x, wrapped lines included -> ${descX.join(', ')}`);
  ok(l.lines.filter((x) => x.kind === 'row' && x.qty).every((q) => q.qtyX === geom.MARGIN_X),
     'and every quantity starts on the content margin');

  const same = await set([S('', [['1', '1']])]);
  const r1 = same.lines[0];
  const qBox = await T('box', geom.MARGIN_X - 4, r1.baseline - 40, r1.x - 6, r1.baseline + 6);
  const tBox = await T('box', r1.x - 4, r1.baseline - 40, r1.x + 80, r1.baseline + 6);
  ok(qBox && tBox && qBox.w > tBox.w,
     `quantities are bold and descriptions are not, with the same glyph in both -> `
     + `"1" inks ${qBox.w}px as a quantity against ${tBox.w}px as a description`);

  /* ---- the two forms of fraction, which is the brief's own distinction ---- */

  const fr = await set([S('', [['1', 'one'], ['½', 'half'], ['⅔', 'two thirds'],
                               ['1½', 'one and a half']])]);
  const rows4 = fr.lines.filter((x) => x.kind === 'row');
  // the FIRST NUMERAL of each quantity, which is what has to match a whole
  // number: the glyph as a whole is not the test, because a stacked fraction
  // can match a digit's overall height while its numerals are two thirds the
  // size -- which is exactly what this change was about.
  // tight to one row: the pitch here is about 45px, so a taller window
  // reaches into the quantity above or below and measures two as one
  // tight to one row AND to the first numeral's own advance (20px at this
  // size): the row pitch is about 45px, so a taller window reaches into the
  // quantity above, and a wider one catches the slash, which overshoots the
  // cap and dips below the baseline the way slashes do.
  const numeral = async (ln) => {
    const b = await T('box', geom.MARGIN_X - 3, ln.baseline - 30,
                      geom.MARGIN_X + 18, ln.baseline + 8);
    // every measurement relative to THIS row's baseline, never the canvas
    return b && { h: b.h, foot: Math.round(ln.baseline) - b.y1, top: Math.round(ln.baseline) - b.y0 };
  };
  const [whole, half, thirds, mixedRow] = [await numeral(rows4[0]), await numeral(rows4[1]),
                                           await numeral(rows4[2]), await numeral(rows4[3])];
  ok(near(half.h, whole.h, 1) && near(thirds.h, whole.h, 1),
     `a standalone fraction is set at the whole numbers' own size -> its first numeral inks `
     + `${half.h}px and ${thirds.h}px against a digit's ${whole.h}px`);
  ok(near(half.foot, whole.foot, 1) && near(thirds.foot, whole.foot, 1),
     `and on the same baseline -> all three feet ${whole.foot}px above it`);
  ok(near(mixedRow.h, whole.h, 1),
     `a mixed number keeps its whole number full size -> ${mixedRow.h}px`);

  // the fraction of a mixed number: smaller, and RAISED off the baseline
  const supBox = await T('box', geom.MARGIN_X + 24, rows4[3].baseline - 30,
                         rows4[3].x - 6, rows4[3].baseline + 8);
  const sup = supBox && { h: supBox.h,
                          foot: Math.round(rows4[3].baseline) - supBox.y1 };
  ok(sup && sup.h < whole.h * 0.8,
     `only the fraction beside it is smaller -> ${sup.h}px against ${whole.h}px`);
  ok(sup && sup.foot >= 4,
     `and it is a superscript: its foot sits ${sup.foot}px clear of the baseline the whole `
     + `number stands on, where the whole number's is ${whole.foot}px`);

  const widths = await page.evaluate(() => {
    const q = (s) => window.__food.recipe.qtyWidth(s, 38);
    return { one: q('1'), half: q('½'), third: q('⅔'), mixed: q('1½') };
  });
  ok(widths.half > widths.one * 2.4 && near(widths.half, widths.third, 2),
     `set on the line it takes a line's room -> ½ is ${widths.half.toFixed(1)}px against a `
     + `digit's ${widths.one.toFixed(1)}, and ⅔ matches it at ${widths.third.toFixed(1)}`);
  ok(widths.mixed - widths.one < widths.half * 0.6,
     `while the superscript inside 1½ stays compact -> ${(widths.mixed - widths.one).toFixed(1)}px`);

  /* ---- dividers, with no control over them ---- */

  const three = await set([S('One', [['1', 'first thing']]), S('Two', [['2', 'second thing']]),
                           S('Three', [['3', 'third thing']])]);
  ok(three.rules.length === 2,
     `three headed sections draw two rules, so none follows the last -> ${three.rules.length}`);
  ok(three.rules.every((r) => r.x === geom.MARGIN_X && r.w === geom.MEASURE && r.h === geom.RULE_H),
     `each spans the content width at one thickness -> x ${three.rules[0].x}, w ${three.rules[0].w}, `
     + `h ${three.rules[0].h}`);
  ok(Math.max(...three.rules.map((r) => r.y)) < Math.max(...three.lines.map((x) => x.baseline)),
     'and the last ingredient sits below the last rule, not under a trailing one');
  const flat = await set([S('', [['1', 'first thing']]), S('', [['2', 'second thing']])]);
  ok(flat.rules.length === 0,
     'a continuous list with no headings draws no rules at all');
  const gone = await page.evaluate(() => ['dividerToggle', 'bgRow', 'titleSize', 'headSize',
    'rowSize', 'rowGap', 'sectionGap', 'pasteBox', 'pasteBtn', 'bulletToggle']
    .filter((id) => document.getElementById(id)));
  ok(gone.length === 0,
     `and the controls the template now owns are gone from the panel -> ${gone.length} left`);
  const kept = await page.evaluate(() => ['titleInput', 'columns', 'sectionsEditor', 'addSection']
    .filter((id) => !document.getElementById(id)));
  ok(kept.length === 0, 'while the content controls remain');

  /* ---- fitting: rise first, then one pixel at a time ---- */

  const five = await set([S('', [['1', 'pound Brussels sprouts, halved'],
    ['2', 'tablespoons olive oil'], ['1', 'teaspoon kosher salt'],
    ['½', 'teaspoon black pepper'], ['', 'Lemon wedges, to serve']])]);
  ok(five.fits && five.row === 38 && five.top === geom.TOP_DEFAULT,
     `a short recipe keeps the standard size and the mockup's framing -> ${five.row}px at `
     + `top ${five.top}`);

  // The rise is now bounded by the CORNER, not by the top safe margin. The
  // corner is top-left and this card sets its content on the left margin, so
  // the block cannot climb past the point where the title would reach the
  // coral: TOP_CEIL, 291, where the old ceiling was TOP_MIN's 100. What that
  // costs is the travel -- 200px of it, about four ingredient rows -- and
  // the card answers by stepping the size down sooner instead.
  ok(geom.TOP_CEIL > geom.TOP_MIN && geom.TOP_CEIL < geom.TOP_DEFAULT,
     `the rise stops clear of the corner rather than at the page margin -> ceiling `
     + `${geom.TOP_CEIL}, between the margin's ${geom.TOP_MIN} and the mockup's `
     + `${geom.TOP_DEFAULT}`);

  // and it is the corner that decides it: the ceiling clears the diagonal,
  // one pixel above it does not
  const ceilClears = await page.evaluate((m) => {
    const hit = window.FoodCore.hitsCorner;
    const k = window.FoodCore.CORNER_CLEAR;
    return { at: hit({ x: m.MARGIN_X - k, y: m.TOP_CEIL - k, w: 0, h: 0 }),
             above: hit({ x: m.MARGIN_X - k, y: m.TOP_CEIL - 1 - k, w: 0, h: 0 }) };
  }, { MARGIN_X: geom.MARGIN_X, TOP_CEIL: geom.TOP_CEIL });
  ok(!ceilClears.at && ceilClears.above,
     'and it is the lowest top that does clear it, by the shared hitsCorner the other '
     + 'cards keep out with');

  let risen = null;
  for (let n = 16; n <= 30 && !risen; n++) {
    const a = await set([big('For the base', n, 1)]);
    if (a.fits && a.top < geom.TOP_DEFAULT) risen = { n, a };
  }
  ok(!risen || risen.a.top >= geom.TOP_CEIL,
     `a block that does rise never goes above that ceiling -> `
     + (risen ? `${risen.n} ingredients at top ${Math.round(risen.a.top)}`
              : 'none rose within the range'));

  // a length that lands between the two ends of the range
  let mid = null;
  for (let n = 16; n <= 30 && !mid; n++) {
    const a = await set([big('For the base', n, 1)]);
    if (a.fits && a.row < 38 && a.row > geom.ROW_MIN) mid = { n, a };
  }
  ok(!!mid && Number.isInteger(mid.a.row),
     `the ingredient size steps in single pixels rather than jumping to the floor -> `
     + `${mid ? mid.a.row : '?'}px at ${mid ? mid.n : '?'} ingredients`);
  ok(!!mid && mid.a.titleSize === 90 && mid.a.head === 52,
     'and the title and the headings are not shrunk with it');

  const back = await set([S('', [['1', 'pound Brussels sprouts, halved']])]);
  ok(back.row === 38, `the standard size comes back when the content does not need it -> ${back.row}px`);

  /* ---- nothing below the floor, nothing in the corner ---- */

  let scan = await T('lowestInk', geom.TRI);
  ok(scan.low <= geom.FLOOR && scan.inCorner === 0,
     `no ink crosses the floor or enters the corner -> lowest ${scan.low}, `
     + `${scan.inCorner} corner pixels`);

  /* ---- too long: the warning, then a new card ---- */

  const over = await set([big('A', 12, 3), big('B', 12, 3)]);
  ok(!over.fits && over.left > 0,
     `a recipe past the card's capacity says how much will not fit -> ${over.left} ingredients`);
  ok(over.row === geom.ROW_MIN && near(over.top, geom.TOP_CEIL, 1),
     `only after the block has risen as far as the corner allows and the size reached its `
     + `floor -> ${over.row}px at top ${Math.round(over.top)}`);
  const note = await page.evaluate(() => document.getElementById('sizeNote').textContent.trim());
  ok(/^⚠/.test(note) && /will not fit/.test(note), `with a warning outside the card -> "${note}"`);
  scan = await T('lowestInk', geom.TRI);
  ok(scan.low <= geom.FLOOR && scan.inCorner === 0,
     `and even overflowing, nothing is clipped onto the corner or past the foot -> `
     + `lowest ${scan.low}, ${scan.inCorner} corner pixels`);

  const before = await page.evaluate(() => window.__carousel.count());
  const rowsBefore = await page.evaluate(() => window.__food.recipe.rows().length);
  await page.click('#continueBtn');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({
    count: window.__carousel.count(),
    style: window.__food.cardStyle(),
    rows: window.__food.recipe.rows().length,
    fits: window.__food.recipe.layout().fits,
  }));
  ok(after.count === before + 2 || after.count === before + 1,
     `continuing adds a card to the carousel rather than a pager of its own -> `
     + `${before} to ${after.count}`);
  ok(after.style === 'recipe' && after.rows > 0 && after.rows < rowsBefore,
     `the overflow moves onto it -> ${after.rows} ingredients of the ${rowsBefore} that did not fit`);
  const firstCard = await page.evaluate(() => {
    window.__carousel.select(0);
    return new Promise((r) => setTimeout(() => r({
      rows: window.__food.recipe.rows().length,
      fits: window.__food.recipe.layout().fits,
    }), 300));
  });
  ok(firstCard.fits, `and the card it came off now fits -> ${firstCard.rows} ingredients, no warning`);

  /* ---- two columns ---- */

  const shortRows = S('Spice blend', [['2', 'tsp cumin'], ['1', 'tsp paprika'], ['1', 'tsp salt'],
    ['½', 'tsp pepper'], ['¼', 'tsp cayenne'], ['1', 'tsp oregano'], ['2', 'tsp garlic powder'],
    ['1', 'tsp onion powder'], ['½', 'tsp thyme'], ['1', 'tsp coriander'], ['¼', 'tsp allspice'],
    ['1', 'bay leaf']]);
  const one = await set([shortRows]);
  const two = await set([shortRows], () => window.__food.recipe.setColumns(2));
  ok(two.columns === 2, `two columns uses both of them -> ${two.columns}`);
  const colX = [...new Set(two.lines.filter((x) => x.kind !== 'head').map((x) => x.x))].sort((a, b) => a - b);
  ok(colX.length === 2 && colX[1] - colX[0] === (geom.MEASURE + geom.GUTTER) / 2,
     `one description x per column -> ${colX.join(' and ')}`);
  const colW = (geom.MEASURE - geom.GUTTER) / 2;
  ok(colW >= 440,
     `and a column is wide enough to read in -> ${colW}px, against the 336 of a 720 measure`);
  // the gutter is empty: nothing of the left column reaches into the right
  const gutterInk = await T('box', geom.MARGIN_X + colW + 2, 300,
                            geom.MARGIN_X + colW + geom.GUTTER - 2, 1400);
  ok(!gutterInk,
     `the gutter between them is clear, so a heading can never read as part of the next `
     + `column -> ${geom.GUTTER}px with no ink in it`);
  // Balanced by HEIGHT, which is what the brief asks for and which is NOT
  // the same as an equal count: the column carrying the section heading
  // takes fewer ingredients to reach the same depth.
  const colFoot = [0, 1].map((c) => Math.max(...two.lines
    .filter((x) => Math.abs(x.x - colX[c]) < 2 || (x.kind === 'head'
      && Math.abs(x.x - (colX[c] - (colX[0] - geom.MARGIN_X))) < 4))
    .map((x) => x.baseline)));
  const perCol = [0, 1].map((c) => two.lines.filter((x) => x.kind === 'row'
    && Math.abs(x.x - colX[c]) < 2).length);
  ok(Math.abs(colFoot[0] - colFoot[1]) <= 1.6 * two.row,
     `balanced by rendered height rather than by count -> the columns end within `
     + `${Math.round(Math.abs(colFoot[0] - colFoot[1]))}px of each other, holding `
     + `${perCol.join(' and ')} ingredients`);
  ok(two.bottom < one.bottom,
     `and the card is shorter for it -> ${Math.round(two.bottom)} against ${Math.round(one.bottom)}`);
  await page.evaluate(() => window.__food.recipe.setColumns(1));

  /* ---- punctuation, and the export ---- */

  await set([S('', [['1', 'cup of something']])]);
  await page.evaluate(() => {
    const t = document.querySelectorAll('.rx-row')[0].querySelector('.rx-text');
    t.value = 'cups "flour" -- sifted';
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.dispatchEvent(new Event('blur', { bubbles: true }));
  });
  await page.waitForTimeout(250);
  const tidied = await page.evaluate(() => document.querySelectorAll('.rx-row')[0]
    .querySelector('.rx-text').value);
  ok(tidied === 'cups “flour”—sifted',
     `typed copy still gets the toolbox's punctuation -> ${JSON.stringify(tidied)}`);

  const exported = await page.evaluate(async () => {
    const url = document.getElementById('canvas').toDataURL('image/jpeg', 1);
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = c.getContext('2d').getImageData(0, 0, 1200, 1500).data;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4 * 97) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    return { worst, kb: Math.round(url.length * 0.75 / 1024) };
  });
  ok(exported.worst <= 3,
     `the exported JPG is the card on screen -> worst sample ${exported.worst} levels apart, `
     + `${exported.kb} KB`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
