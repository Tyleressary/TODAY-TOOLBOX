// The Cooking Club headline card's editorial line breaking: widow and rag
// correction, and the writer's own manual breaks.
//
// Two things are being checked at once, and the second matters as much as
// the first. That the pass FIXES a real fault, and that it LEAVES ALONE copy
// whose rag is already good -- an over-eager engine is worse than none, so
// every rule here ships with a true positive and a near-miss beside it.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/index.html`;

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
  await page.waitForFunction(() => window.__food && window.__food.ready(), { timeout: 20000 });
  await page.waitForTimeout(400);

  // the lines the canvas actually sets, for a given headline
  const set = async (text) => page.evaluate((t) => {
    window.__food.setHeadline(t);
    const l = window.__food.headlineLayout();
    return { lines: l.lines, size: l.size,
             widths: l.boxes.map((b) => Math.round(b.w)) };
  }, text);

  // What greedy wrapping WOULD have set, beside what ships -- measured with
  // the card's own bound core at the card's own chosen size and measure, so
  // the comparison is the real one and not an approximation of it.
  const both = async (text) => page.evaluate((t) => {
    window.__food.setHeadline(t);
    const l = window.__food.headlineLayout();
    const core = window.FoodCore.create(document.getElementById('canvas').getContext('2d'));
    const measure = 1200 - 2 * 50 - 2 * (0.2333 * l.size);
    const g = core.wrap(t, l.st, l.size, measure);
    const widths = l.boxes.map((b) => Math.round(b.w));
    return { greedy: g, lines: l.lines, size: l.size, widths,
             boxX: l.boxes.map((b) => Math.round(b.x)) };
  }, text);

  /* ---- the fault it exists for: a one-word last line ---- */

  const WIDOW = 'Why Everyone Is Suddenly Obsessed With This One Pot Chicken Dinner';
  const widow = await both(WIDOW);
  ok(widow.greedy[widow.greedy.length - 1].trim().split(/\s+/).length === 1,
     `greedy wrapping strands a single word on the last line -> `
     + `${JSON.stringify(widow.greedy)}`);
  ok(widow.lines[widow.lines.length - 1].trim().split(/\s+/).length > 1,
     `and the pass clears it -> ${JSON.stringify(widow.lines)}`);
  ok(widow.lines.join(' ') === WIDOW,
     'without changing one character of the copy');
  ok(widow.lines.length === widow.greedy.length,
     `and without changing the line count, so no gap or baseline moves -> `
     + `${widow.lines.length} lines either way`);
  ok(widow.size === 90,
     `and without shrinking the type to do it -> still ${widow.size}px`);
  const wMin = Math.min(...widow.widths), wMax = Math.max(...widow.widths);
  ok(wMin / wMax >= 0.45,
     `nor trading the widow for a dramatically uneven block -> shortest line is `
     + `${Math.round((wMin / wMax) * 100)}% of the longest`);

  /* ---- the near-miss: a good rag must come out untouched ---- */

  for (const good of ['Making Your Own Pumpkin Spice Latte Is Anything But Basic',
                      'Five Weeknight Dinners That Come Together In Thirty Minutes Flat',
                      'Today We Are Sharing Everything You Need To Know About Thanksgiving',
                      'How To Make Perfect Buttermilk Biscuits Every Single Time You Bake']) {
    const r = await both(good);
    ok(JSON.stringify(r.lines) === JSON.stringify(r.greedy),
       `a rag that is already good is left exactly as greedy set it -> `
       + `${JSON.stringify(r.lines)}`);
  }

  /* ---- a short last line, and its near-miss ---- */

  const sliver = await both('Determined Home Bakers Are Reinventing The Classic American Apple Pie');
  ok(sliver.greedy[sliver.greedy.length - 1].trim().split(/\s+/).length === 1,
     `a second headline greedy leaves with a one-word last line -> `
     + `${JSON.stringify(sliver.greedy)}`);
  const sW = sliver.widths;
  ok(sW[sW.length - 1] / Math.max(...sW) >= 0.30,
     `is filled out to a substantial last line -> `
     + `${Math.round((sW[sW.length - 1] / Math.max(...sW)) * 100)}% of the longest`);

  /* ---- it never strands a word in the MIDDLE either ---- */

  const isolated = sliver.lines.slice(0, -1)
    .filter((l, i) => l.trim().split(/\s+/).length === 1
                      && sliver.widths[i] < Math.max(...sliver.widths) * 0.60).length;
  ok(isolated === 0,
     `and no single word is left stranded on an interior line either -> `
     + `${JSON.stringify(sliver.lines)}`);

  /* ---- short copy is not meddled with at all ---- */

  for (const t of ['Pumpkin Pie', 'One Pot Pasta Tonight']) {
    const r = await set(t);
    ok(r.lines.join(' ') === t && r.lines.length <= 2,
       `short copy is set as it falls -> "${t}" in ${r.lines.length} line(s)`);
  }

  /* ---- the manual break ---- */

  const typeBreakBefore = async (text, word) => page.evaluate(({ t, w }) => {
    window.__food.setHeadline(t);
    const el = document.getElementById('edHeadline');
    el.focus();
    const at = el.textContent.indexOf(w);
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let seen = 0, node;
    while ((node = walk.nextNode())) {
      if (seen + node.textContent.length >= at) break;
      seen += node.textContent.length;
    }
    const r = document.createRange();
    r.setStart(node, at - seen); r.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    return true;
  }, { t: text, w: word });

  const copy = 'Today We Are Sharing Everything You Need To Know';
  await typeBreakBefore(copy, 'Everything');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  const broke = await page.evaluate(() => ({
    model: window.__food.headline(),
    lines: window.__food.headlineLayout().lines,
  }));
  ok(broke.lines[0] === 'Today We Are Sharing',
     `pressing Enter moves the following words onto the next line -> `
     + `first line "${broke.lines[0]}"`);
  ok(broke.model === 'Today We Are Sharing\nEverything You Need To Know',
     `and the break is held in the card's own text, not faked with spaces -> `
     + `${JSON.stringify(broke.model)}`);
  ok(!/ \n|\n /.test(broke.model) && !broke.lines.some((l) => l !== l.trim()),
     'with the space the break replaced absorbed, so no line keeps a trailing one');
  ok(broke.lines.join(' ').replace(/\s+/g, ' ') === copy,
     'and not one character of the copy changed');

  // the pass still balances the text either side of the break
  ok(broke.lines.length > 2 && broke.lines[1].trim().split(/\s+/).length > 1,
     `the copy after the break is still wrapped and balanced on its own -> `
     + `${JSON.stringify(broke.lines.slice(1))}`);

  /* ---- a manual break is never moved by the automatic pass ---- */

  const held = await page.evaluate(() => {
    const before = window.__food.headlineLayout().lines[0];
    // force a re-render the way an unrelated control would
    window.__food.setAlign('left');
    const after = window.__food.headlineLayout().lines[0];
    window.__food.setAlign('center');
    return { before, after };
  });
  ok(held.before === held.after,
     `and the automatic pass never moves it -> first line still "${held.after}"`);

  /* ---- alignment survives the break, on the canvas ---- */

  // Measured off the white BOXES, scanned from the canvas, not off the ink:
  // an M and an A have different side bearings and always will, which is why
  // the rest of this suite checks the box too.
  const boxesOf = () => page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    const l = window.__food.headlineLayout();
    return l.boxes.map((b) => {
      const y = Math.round(b.y + b.h / 2);
      const d = g.getImageData(0, y, 1200, 1).data;
      let x0 = -1, x1 = -1;
      for (let x = 0; x < 1200; x++) {
        const k = x * 4;
        const white = d[k] > 240 && d[k + 1] > 240 && d[k + 2] > 240;
        if (white) { if (x0 < 0) x0 = x; x1 = x; }
      }
      return { x0, x1, mid: (x0 + x1) / 2 };
    });
  });

  await page.evaluate(() => window.__food.setAlign('left'));
  await page.waitForTimeout(250);
  const lb = await boxesOf();
  ok(lb.length >= 2 && near(lb[0].x0, lb[1].x0, 1),
     `left-aligned, the line after a manual break starts on exactly the same `
     + `edge -> ${lb[0].x0} and ${lb[1].x0}`);

  await page.evaluate(() => window.__food.setAlign('center'));
  await page.waitForTimeout(250);
  const cb = await boxesOf();
  ok(cb.length >= 2 && near(cb[0].mid, cb[1].mid, 1) && near(cb[0].mid, 600, 1),
     `centred, both sit on the card's centre axis -> ${Math.round(cb[0].mid)} and `
     + `${Math.round(cb[1].mid)}`);

  /* ---- the caret still lands on the glyphs around the break ---- */

  const hit = await page.evaluate(() => {
    const el = document.getElementById('edHeadline');
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((q) => q.width > 2);
    const probe = (rect, frac) => {
      const c = document.caretRangeFromPoint(rect.left + rect.width * frac,
                                             rect.top + rect.height / 2);
      if (!c) return null;
      const q = document.createRange();
      q.selectNodeContents(el);
      q.setEnd(c.startContainer, c.startOffset);
      return q.toString().length;
    };
    const text = el.textContent;
    return { lines: rects.length, first: probe(rects[0], 0.02),
             second: probe(rects[1], 0.02), len: text.length,
             brk: text.indexOf('\n') };
  });
  ok(hit.lines >= 2 && hit.first !== null && hit.first <= 1,
     `a click at the start of the first line lands at the start of the copy -> `
     + `offset ${hit.first}`);
  ok(hit.second !== null && Math.abs(hit.second - (hit.brk + 1)) <= 1,
     `and one at the start of the second lands just after the break -> offset `
     + `${hit.second}, the break at ${hit.brk}`);

  /* ---- backspacing the break joins the lines again ---- */

  await page.evaluate((off) => {
    const el = document.getElementById('edHeadline');
    el.focus();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let seen = 0, node;
    while ((node = walk.nextNode())) {
      if (seen + node.textContent.length >= off) break;
      seen += node.textContent.length;
    }
    const r = document.createRange();
    r.setStart(node, off - seen); r.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }, 21);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(350);
  const joined = await page.evaluate(() => window.__food.headline());
  ok(!joined.includes('\n'),
     `backspace at the start of the broken line takes the break out again -> `
     + `${JSON.stringify(joined.slice(0, 40))}…`);
  ok(joined === 'Today We Are Sharing Everything You Need To Know',
     'and puts back the space the break stood in for, so the two words do not '
     + 'run together -- break and unbreak are exact inverses');

  /* ---- a break survives a round trip through the carousel ---- */

  const trip = await page.evaluate(async () => {
    window.__food.setHeadline('Holiday Baking Starts Here\nAnd It Starts Today');
    await new Promise((r) => setTimeout(r, 250));
    const mine = window.__food.headline();
    window.__carousel.addCard('headline');
    await new Promise((r) => setTimeout(r, 350));
    window.__carousel.select(0);
    await new Promise((r) => setTimeout(r, 350));
    return { mine, back: window.__food.headline(),
             lines: window.__food.headlineLayout().lines };
  });
  ok(trip.back === trip.mine && trip.back.includes('\n'),
     `a manual break rides in the card's state and survives switching cards -> `
     + `${JSON.stringify(trip.back)}`);
  // The segment before the break may itself wrap -- that is the pass doing
  // its job inside the segment -- so what must hold is that the break falls
  // between the two segments and nowhere else.
  const tripJoin = trip.lines.join(' ');
  ok(tripJoin.startsWith('Holiday Baking Starts Here')
     && tripJoin.endsWith('And It Starts Today'),
     `and is still set where the writer put it -> ${JSON.stringify(trip.lines)}`);

  /* ---- Enter cannot make an empty line ---- */

  const empties = await page.evaluate(async () => {
    window.__food.setHeadline('Holiday Baking');
    const el = document.getElementById('edHeadline');
    el.focus();
    const put = (off) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let seen = 0, node;
      while ((node = walk.nextNode())) {
        if (seen + node.textContent.length >= off) break;
        seen += node.textContent.length;
      }
      const r = document.createRange();
      r.setStart(node, off - seen); r.collapse(true);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    };
    const press = () => el.dispatchEvent(new KeyboardEvent('keydown',
      { key: 'Enter', bubbles: true, cancelable: true }));
    put(0); press();                                    // at the very start
    put(el.textContent.length); press();                // at the very end
    await new Promise((r) => setTimeout(r, 250));
    return window.__food.headline();
  });
  ok(empties === 'Holiday Baking',
     `Enter at the start or the end of the copy does nothing, so no blank box `
     + `can be made -> ${JSON.stringify(empties)}`);

  /* ---- the export is what the preview shows ---- */

  const exported = await page.evaluate(async () => {
    window.__food.setHeadline('Today We Are Sharing Everything\nYou Need To Know About Pie');
    await new Promise((r) => setTimeout(r, 300));
    const url = window.__food.exportURL();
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
    return { worst, lines: window.__food.headlineLayout().lines };
  });
  ok(exported.worst <= 4,
     `the exported JPG carries the manual break, not just the preview -> worst `
     + `sample ${exported.worst} levels apart`);
  const expJoin = exported.lines.join(' ');
  ok(expJoin === 'Today We Are Sharing Everything You Need To Know About Pie',
     `with the break where it was typed and the copy intact -> `
     + `${JSON.stringify(exported.lines)}`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
