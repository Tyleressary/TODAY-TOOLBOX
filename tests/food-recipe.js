// The Cooking Club Recipe card: the measured composition, the ingredient
// columns, composed fractions, the dividers, the fitting sweep and the
// continuation card, the parser, and the export.
//
// Read off the RENDERED CANVAS wherever it can be. A layout object agreeing
// with itself proves nothing about a design brief whose words are "a
// consistent measurement column", "align with the ingredient description"
// and "a thin horizontal divider".
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/recipe.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;
const S = (heading, rows) => ({ heading, rows: rows.map(([qty, text]) => ({ qty, text })) });

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__recipe && window.__recipe.ready(), { timeout: 20000 });
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    window.T = {
      px: (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
      // the card's ink, whatever the background is set to
      ink: (x, y) => {
        const d = g.getImageData(x, y, 1, 1).data;
        return Math.abs(d[0] - 54) < 60 && Math.abs(d[1] - 59) < 60 && Math.abs(d[2] - 67) < 60;
      },
      // the ink's bounding box inside a rectangle
      box: (x0, y0, x1, y1) => {
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        const w = x1 - x0;
        let ax = 1e9, ay = 1e9, bx = -1, by = -1;
        for (let y = 0; y < y1 - y0; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (Math.abs(d[i] - 54) < 60 && Math.abs(d[i + 1] - 59) < 60 && Math.abs(d[i + 2] - 67) < 60) {
              if (x < ax) ax = x; if (x > bx) bx = x;
              if (y < ay) ay = y; if (y > by) by = y;
            }
          }
        }
        return bx < 0 ? null : { x0: ax + x0, y0: ay + y0, x1: bx + x0, y1: by + y0,
                                 w: bx - ax + 1, h: by - ay + 1 };
      },
      // the lowest inked row anywhere on the card, and whether any ink sits
      // inside the corner's triangle
      lowestInk: (tri) => {
        const d = g.getImageData(0, 0, 1200, 1500).data;
        let low = -1, inCorner = 0;
        for (let y = 0; y < 1500; y++) {
          for (let x = 0; x < 1200; x++) {
            const i = (y * 1200 + x) * 4;
            const isInk = Math.abs(d[i] - 54) < 40 && Math.abs(d[i + 1] - 59) < 40
                        && Math.abs(d[i + 2] - 67) < 40;
            if (!isInk) continue;
            if (y > low) low = y;
            if ((1200 - x) + y < tri) inCorner++;
          }
        }
        return { low, inCorner };
      },
      // what the face measures, for comparing drawn ink against the real thing
      measure: (text, weight, size) => {
        const c = document.createElement('canvas').getContext('2d');
        c.font = `${weight} ${size}px 'Source Sans 3 Canvas'`;
        const m = c.measureText(text);
        return { adv: m.width, ink: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
                 asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent };
      },
    };
  });

  const T = (fn, ...a) => page.evaluate(({ fn, a }) => window.T[fn](...a), { fn, a });
  const L = () => page.evaluate(() => {
    const l = window.__recipe.layout();
    return { row: l.row, head: l.head, titleSize: l.titleSize, d: l.d, top: l.top,
             listTop: l.listTop, columns: l.columns, left: l.left, fits: l.fits,
             title: l.title, titleX: l.titleX, titleBase: l.titleBase, floor: l.floor,
             margin: l.margin, measure: l.measure, bottom: l.bottom,
             rules: l.rules.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y),
                                          w: Math.round(r.w), h: r.h })),
             lines: l.lines.map((x) => ({ kind: x.kind, text: x.text, x: Math.round(x.x),
                                          baseline: Math.round(x.baseline), size: x.size,
                                          qty: x.qty, qtyX: x.qtyX })) };
  });
  const geom = await page.evaluate(() => window.__recipe.geom);
  const set = async (sections, after) => {
    await page.evaluate(({ s }) => window.__recipe.setRecipe(s), { s: sections });
    if (after) await page.evaluate(after);
    await page.waitForTimeout(260);
    return L();
  };

  /* ---- the mockup's composition, which is the design reference ---- */

  let l = await L();
  const bg = await T('px', 60, 700);
  ok(near(bg[0], 255, 3) && near(bg[1], 246, 3) && near(bg[2], 234, 3),
     `the card is the brand's cream -> rgb(${bg}) against the --amber-100 it is set from`);

  const titleBox = await T('box', 0, 150, 1200, 420);
  ok(near(titleBox.x0, geom.MARGIN_X, 3),
     `the title starts on the content margin -> ${titleBox.x0} against ${geom.MARGIN_X} `
     + '(the mockup measures 240)');
  ok(near(titleBox.y0, geom.TOP_DEFAULT, 3),
     `and its ink top is the mockup's own -> ${titleBox.y0} against ${geom.TOP_DEFAULT} `
     + '(the mockup measures 304)');
  const titleWant = await T('measure', 'Ingredients', 900, 90);
  ok(near(titleBox.w, titleWant.ink, 4) && l.titleSize === 90,
     `set in Black at 90, which is what the mockup's own "Ingredients" solves to -> `
     + `inks ${titleBox.w} against ${titleWant.ink.toFixed(0)}, and the mockup's 459`);

  const heads = l.lines.filter((x) => x.kind === 'head');
  // measured on the INK, because that is what the eye lines up and what the
  // card aligns: the pen sits a side bearing to the left of it
  const headInk = [];
  for (const h of heads) {
    const b = await T('box', geom.MARGIN_X - 14, h.baseline - 46, geom.MARGIN_X + 40, h.baseline + 4);
    headInk.push(b && b.x0);
  }
  ok(heads.length === 3 && l.head === 52 && headInk.every((x) => near(x, geom.MARGIN_X, 2)),
     `the section headings are Bold 52, inking on the same margin as the title -> `
     + `${headInk.join(', ')} against ${geom.MARGIN_X}`);
  const headWant = await T('measure', 'Roasted Pumpkin', 700, 52);
  const headBox = await T('box', 0, heads[0].baseline - 50, 1200, heads[0].baseline + 8);
  ok(near(headBox.w, headWant.ink, 5),
     `and "Roasted Pumpkin" inks what the mockup's does -> ${headBox.w} against `
     + `${headWant.ink.toFixed(0)}, the mockup's 395`);

  /* ---- the measurement column ---- */

  const descX = [...new Set(l.lines.filter((x) => x.kind !== 'head').map((x) => x.x))];
  ok(descX.length === 1,
     `every ingredient description starts at one x, wrapped lines included -> ${descX.join(', ')}`);
  const conts = l.lines.filter((x) => x.kind === 'cont');
  ok(conts.length > 0 && conts.every((c) => c.x === descX[0]),
     `a wrapped line aligns with the description and not the quantity -> ${conts.length} `
     + `continuation line(s) at ${descX[0]}, quantities at ${geom.MARGIN_X}`);
  const qtyLines = l.lines.filter((x) => x.kind === 'row' && x.qty);
  ok(qtyLines.every((q) => q.qtyX === geom.MARGIN_X),
     `and every quantity starts on the content margin -> ${qtyLines.length} of them at `
     + `${[...new Set(qtyLines.map((q) => q.qtyX))].join(',')}`);
  ok(descX[0] > geom.MARGIN_X + geom.QTY_MIN_EM * l.row,
     `the column is derived from the widest quantity, not fixed at the mockup's 38 -> `
     + `${descX[0] - geom.MARGIN_X} wide, which its own ¾ fits inside`);

  /* ---- bold quantities, regular descriptions: measured off the ink ---- */

  const sameGlyph = await set([S('', [['1', '1']])]);
  const row1 = sameGlyph.lines[0];
  const qBox = await T('box', geom.MARGIN_X - 4, row1.baseline - 40, row1.x - 4, row1.baseline + 6);
  const tBox = await T('box', row1.x - 4, row1.baseline - 40, row1.x + 80, row1.baseline + 6);
  ok(qBox && tBox && qBox.w > tBox.w,
     `the quantity is bold and the description is not, with the same glyph in both -> `
     + `"1" inks ${qBox.w}px in the quantity column against ${tBox.w}px in the description`);

  /* ---- fractions are built from the face, not asked of it ---- */

  // The self-hosted subset carries ½ ¼ ¾ but not ⅓ ⅔ ⅛ ⅜ ⅝ ⅞, so a fraction
  // is composed from the face's own digits and U+2044. All of them are then
  // built the same way, which is what this checks: a fallback glyph would
  // not share the composed ones' ink band.
  const fr = await set([S('', [['½', 'cup one'], ['⅔', 'cup two'], ['⅜', 'cup three']])]);
  const bands = [];
  for (const line of fr.lines.filter((x) => x.kind === 'row')) {
    // tight to this row: at a 45px pitch a 46px window reaches into the
    // quantity above and measures two rows as one
    const b = await T('box', geom.MARGIN_X - 4, line.baseline - 32, line.x - 6, line.baseline + 8);
    bands.push(b);
  }
  ok(bands.every(Boolean), `⅓-family fractions draw ink at all -> ${bands.map((b) => b && b.w).join(', ')}px wide`);
  const tops = bands.map((b) => b.y1 - b.y0);
  ok(Math.max(...tops) - Math.min(...tops) <= 2,
     `and ½, ⅔ and ⅜ are built alike, so they share one ink band -> heights ${tops.join(', ')}`);
  const widths = bands.map((b) => b.w);
  ok(Math.max(...widths) - Math.min(...widths) <= 4,
     `and one width -> ${widths.join(', ')}`);

  /* ---- dividers ---- */

  const three = await set([S('One', [['1', 'first thing']]), S('Two', [['2', 'second thing']]),
                           S('Three', [['3', 'third thing']])]);
  ok(three.rules.length === 2,
     `three sections draw two rules, so none follows the last -> ${three.rules.length}`);
  ok(three.rules.every((r) => r.x === geom.MARGIN_X && r.w === geom.MEASURE && r.h === geom.RULE_H),
     `each spans the content width at the mockup's thickness -> x ${three.rules[0].x}, w `
     + `${three.rules[0].w}, h ${three.rules[0].h} (the mockup: 238 to 969, 3px)`);
  const lowestText = Math.max(...three.lines.map((x) => x.baseline));
  ok(Math.max(...three.rules.map((r) => r.y)) < lowestText,
     'and the last ingredient is below the last rule, not under a trailing one');
  const ruleBox = await T('box', geom.MARGIN_X, three.rules[0].y - 1, geom.MARGIN_X + geom.MEASURE,
                          three.rules[0].y + geom.RULE_H + 1);
  ok(ruleBox && near(ruleBox.w, geom.MEASURE, 2) && near(ruleBox.h, geom.RULE_H, 1),
     `and it is really drawn, in the text colour -> ${ruleBox.w}x${ruleBox.h} on the canvas`);

  const off = await set([S('One', [['1', 'first thing']]), S('Two', [['2', 'second thing']])],
                        () => window.__recipe.setDividers(false));
  ok(off.rules.length === 0, 'switching dividers off removes them');
  await page.evaluate(() => window.__recipe.setDividers(true));

  const flat = await set([S('', [['1', 'first thing']]), S('', [['2', 'second thing']])]);
  ok(flat.rules.length === 0 && flat.lines.filter((x) => x.kind === 'head').length === 0,
     'a recipe with no section headings is one continuous list: no headings, no rules');

  /* ---- the brief's recipes ---- */

  const five = await set([S('', [['1', 'pound Brussels sprouts, halved'],
    ['2', 'tablespoons olive oil'], ['1', 'teaspoon kosher salt'],
    ['½', 'teaspoon black pepper'], ['', 'Lemon wedges, to serve']])]);
  ok(five.fits && five.row === 38 && five.d === 1 && five.top === geom.TOP_DEFAULT,
     `five ingredients stay at the designed size and spacing rather than growing to fill `
     + `the card -> ${five.row}px, spacing ${five.d * 100}%, top ${five.top}`);

  const twelve = await set([S('', [['1', 'pound Brussels sprouts, halved'],
    ['2', 'medium sweet potatoes, peeled, cut into 1-inch pieces'],
    ['½', 'cup plus 2 tablespoons olive oil, divided'],
    ['2', 'teaspoons kosher salt, plus more to taste, divided'], ['½', 'cup sherry vinegar'],
    ['1', 'teaspoon freshly ground black pepper'], ['1', 'clove garlic, grated'],
    ['1', '(16-ounce) box fusilli'], ['1', 'cup pitted Castelvetrano olives, roughly chopped'],
    ['1', 'small head radicchio, thinly sliced'], ['1', '(4-ounce) log goat cheese'],
    ['½', 'cup hulled pepitas']])]);
  ok(twelve.fits && twelve.row === 38,
     `twelve fit at the designed size too -> ${twelve.row}px, ${twelve.left} left over`);

  const sections = await set([
    S('For the roasted vegetables', [['2', 'pounds Brussels sprouts, trimmed and halved'],
      ['3', 'medium sweet potatoes, peeled and cut into 1-inch pieces'],
      ['½', 'cup plus 2 tablespoons extra-virgin olive oil, divided']]),
    S('For the sherry dressing', [['½', 'cup aged sherry vinegar'],
      ['2', 'cloves garlic, grated on a microplane'], ['⅔', 'cup extra-virgin olive oil'],
      ['', 'Kosher salt and freshly ground black pepper, to taste']]),
    S('To finish', [['1', '(16-ounce) box fusilli or other short curly pasta'],
      ['1', 'small head radicchio, cored and very thinly sliced'], ['½', 'cup hulled pepitas']])]);
  ok(sections.fits && sections.rules.length === 2,
     `three sections with long descriptions fit, with two rules -> ${sections.row}px at `
     + `spacing ${Math.round(sections.d * 100)}%`);
  const wrapped = sections.lines.filter((x) => x.kind === 'cont');
  ok(wrapped.length >= 2,
     `long descriptions wrap rather than overrun the measure -> ${wrapped.length} continuation lines`);

  /* ---- nothing below the floor, nothing in the corner ---- */

  const tri = geom.TRI;
  let scan = await T('lowestInk', tri);
  ok(scan.low <= geom.FLOOR,
     `no ink crosses the floor above the card's foot -> lowest ink at ${scan.low}, floor ${geom.FLOOR}`);
  ok(scan.inCorner === 0,
     `and none enters the corner's triangle -> ${scan.inCorner} pixels inside it`);

  /* ---- too long: the warning, then the continuation card ---- */

  const big = (tag, n) => S(tag, Array.from({ length: n }, (_, i) => [String(i + 1),
    `tablespoons of a rather long ingredient description number ${i + 1}, finely chopped and divided`]));
  const over = await set([big('For the base', 10), big('For the sauce', 10), big('To finish', 10)]);
  ok(!over.fits && over.left > 0,
     `a recipe past the card's capacity reports what will not fit -> ${over.left} ingredients`);
  ok(over.row === geom.ROW.min,
     `only after the sweep has gone as far as it may -> down to ${over.row}px, the floor of the `
     + `readable range, never past it`);
  const note = await page.evaluate(() => document.getElementById('sizeNote').textContent.trim());
  ok(/^⚠/.test(note) && /will not fit/.test(note),
     `with the warning the brief asks for, outside the card -> "${note}"`);
  const warnColour = await page.evaluate(() => getComputedStyle(document.getElementById('sizeNote')).color);
  ok(/rgb\(\s*(1[5-9]\d|2[0-5]\d)/.test(warnColour), `shown in red -> ${warnColour}`);
  scan = await T('lowestInk', tri);
  ok(scan.low <= geom.FLOOR && scan.inCorner === 0,
     `and even overflowing, nothing is drawn past the floor or into the corner -> lowest ink `
     + `${scan.low}, ${scan.inCorner} corner pixels`);

  const before = await page.evaluate(() => window.__recipe.pageCount());
  await page.click('#continueBtn');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => window.__recipe.pageCount());
  const card1 = await L();
  ok(after === before + 1 && card1.fits,
     `continuing puts the overflow on a new card and leaves this one fitting -> `
     + `${before} card to ${after}, ${card1.left} left over`);
  ok(card1.row === 38,
     `and the split is taken at the card's own size rather than the squeezed one, so the type `
     + `comes back up -> ${card1.row}px`);
  await page.evaluate(() => window.__recipe.setPage(1));
  await page.waitForTimeout(300);
  const card2 = await L();
  ok(card2.title.endsWith('(cont.)'),
     `card 2 titles itself as the continuation -> "${card2.title}"`);
  ok(card2.lines.filter((x) => x.kind === 'head').length > 0,
     'and repeats the heading of the section it carries on');
  await page.evaluate(() => window.__recipe.setPage(0));

  /* ---- two columns ---- */

  const shortRows = S('Spice blend', [['2', 'tsp cumin'], ['1', 'tsp paprika'], ['1', 'tsp salt'],
    ['½', 'tsp pepper'], ['¼', 'tsp cayenne'], ['1', 'tsp oregano'], ['2', 'tsp garlic powder'],
    ['1', 'tsp onion powder'], ['½', 'tsp thyme'], ['1', 'tsp coriander'], ['¼', 'tsp allspice'],
    ['1', 'bay leaf']]);
  const one = await set([shortRows]);
  const two = await set([shortRows], () => window.__recipe.setColumns(2));
  ok(two.columns === 2, `two columns uses both of them -> ${two.columns} column(s) drawn`);
  const colX = [...new Set(two.lines.filter((x) => x.kind !== 'head').map((x) => x.x))].sort((a, b) => a - b);
  ok(colX.length === 2 && colX[1] - colX[0] === (geom.MEASURE + geom.COL_GUTTER) / 2,
     `with one description x per column -> ${colX.join(' and ')}`);
  const perCol = [0, 1].map((c) => two.lines.filter((x) => x.kind === 'row'
    && Math.abs(x.x - colX[c]) < 2).length);
  ok(Math.abs(perCol[0] - perCol[1]) <= 1,
     `balanced by height rather than filling the first -> ${perCol.join(' and ')} ingredients`);
  ok(two.bottom < one.bottom,
     `and the card is shorter for it -> ${Math.round(two.bottom)} against ${Math.round(one.bottom)}`);
  await page.evaluate(() => window.__recipe.setColumns(1));

  /* ---- the parser, on TODAY.com's own list ---- */

  const parsed = await page.evaluate(() => window.__recipe.parse(
    `1 pound Brussels sprouts, halved
2 medium sweet potatoes, peeled, cut into 1-inch pieces
1/2 cup plus 2 tablespoons olive oil, divided
For the dressing:
1 clove garlic, grated
1 (16-ounce) box fusilli
1 1/2 cups pitted olives, roughly chopped
1-2 small heads radicchio, thinly sliced
Kosher salt, to taste
0.5 ounce fresh ginger
2/3 cup water`));
  const flatRows = parsed.flatMap((s) => s.rows);
  ok(parsed.length === 2 && parsed[1].heading === 'For the dressing',
     `a trailing colon starts a section -> ${parsed.length} sections, the second "${parsed[1].heading}"`);
  ok(flatRows.length === 10, `every line survives as an ingredient -> ${flatRows.length} of 10`);
  const byText = (frag) => flatRows.find((r) => r.text.includes(frag));
  ok(byText('Brussels').qty === '1' && byText('sweet potatoes').qty === '2',
     'whole numbers come off the front');
  ok(byText('olive oil, divided').qty === '½' && byText('water').qty === '⅔',
     `1/2 and 2/3 are set as ½ and ⅔ -> "${byText('olive oil, divided').qty}" and `
     + `"${byText('water').qty}"`);
  ok(byText('pitted olives').qty === '1½', `a mixed number too -> "${byText('pitted olives').qty}"`);
  ok(byText('radicchio').qty === '1–2', `a range keeps both numbers -> "${byText('radicchio').qty}"`);
  ok(byText('fresh ginger').qty === '0.5', `a decimal is left as a decimal -> "${byText('fresh ginger').qty}"`);
  ok(byText('box fusilli').qty === '1' && byText('box fusilli').text === '(16-ounce) box fusilli',
     `a package size is not mistaken for a quantity -> "${byText('box fusilli').text}"`);
  ok(byText('sweet potatoes').text.includes('1-inch pieces'),
     'and a measurement inside a description is left alone');
  ok(byText('Kosher salt').qty === '' && byText('Kosher salt').text === 'Kosher salt, to taste',
     'a line with no quantity is kept whole rather than split or dropped');

  /* ---- what the editor and the export do ---- */

  await set([S('', [['1', 'cup of something']])]);
  await page.fill('#pasteBox', '2 cups flour\n1/4 teaspoon salt');
  await page.click('#pasteBtn');
  await page.waitForTimeout(300);
  const fields = await page.evaluate(() => [...document.querySelectorAll('.rx-row')]
    .map((r) => [r.querySelector('.rx-qty').value, r.querySelector('.rx-text').value]));
  ok(fields.length === 2 && fields[0][0] === '2' && fields[1][0] === '¼',
     `a pasted list lands in the editable fields -> ${JSON.stringify(fields)}`);
  const report = await page.evaluate(() => document.getElementById('pasteNote').textContent);
  ok(/2 ingredients/.test(report), `and says what it read -> "${report}"`);

  await page.evaluate(() => {
    const r = document.querySelectorAll('.rx-row')[0];
    r.querySelector('.rx-text').value = 'cups "flour" -- sifted';
    r.querySelector('.rx-text').dispatchEvent(new Event('input', { bubbles: true }));
    r.querySelector('.rx-text').dispatchEvent(new Event('blur', { bubbles: true }));
  });
  await page.waitForTimeout(250);
  const tidied = await page.evaluate(() => document.querySelectorAll('.rx-row')[0]
    .querySelector('.rx-text').value);
  ok(tidied === 'cups “flour”—sifted',
     `typed copy gets the toolbox's punctuation -> ${JSON.stringify(tidied)}`);

  const same = await page.evaluate(async () => {
    const url = window.__recipe.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = g.getImageData(0, 0, 1200, 1500).data;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4 * 97) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    return { worst, bytes: Math.round(url.length * 0.75 / 1024) };
  });
  ok(same.worst <= 3,
     `the exported JPG is the card on screen -> worst sample ${same.worst} levels apart, `
     + `${same.bytes} KB`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
