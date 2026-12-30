// The Split Image tool's layouts, and the hero split that made them uneven.
//
// Every layout this tool offered divided the canvas evenly — `getPanelRect()`
// was `w / layout.count` — so a 2-split was always 1200/1200 on the 2400x1200
// canvas. The supplied mockup asks for 1440 + 960, which is 60/40, and a
// mirror of it.
//
// THE CHECKS READ THE CANVAS, NOT THE LAYOUT. That is the lesson the Jenna &
// Sheinelle text card cost: every assertion there read the layout object —
// nothing hidden, the right top, the right band — and all of them passed while
// the card on screen was missing a line, because a second floor inside the
// draw was quietly dropping it. A boundary the layout claims is not a boundary
// the tool drew, so the panel edges and the divider are found by scanning
// pixels.
//
// The tool has no `window.__card` to drive, which is as it should be: it is
// driven here exactly as a writer drives it, by clicking the controls.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/split-image/index.html`;

// Measured off the supplied figure: two blocks of 601 and 398 of its 1074px
// width, a ratio of 1.510 against 1440/960's 1.500, both full height. The
// figure's outer white margin is its own presentation — it is asymmetric, 27px
// left against 40px right — and this tool draws none.
const HERO = 0.6;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const errs = [];
  const page = await (await br.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Drive the two controls and read the result off the rendered pixels: the
  // run of pure white across the middle of the canvas IS the divider, and what
  // lies either side of it is what the two panels actually occupy.
  const shot = (size, layout) => page.evaluate(async ([s, L]) => {
    document.querySelector(`#sizeGroup button[data-value="${s}"]`).click();
    await new Promise((r) => setTimeout(r, 50));
    const btn = document.querySelector(`#splitsGroup button[data-value="${L}"]`);
    const disabled = btn.disabled;
    if (!disabled) { btn.click(); await new Promise((r) => setTimeout(r, 50)); }
    const cv = document.getElementById('canvas');
    const ctx = cv.getContext('2d');
    const d = ctx.getImageData(0, Math.floor(cv.height / 2), cv.width, 1).data;
    const white = [];
    for (let x = 0; x < cv.width; x++) {
      const i = x * 4;
      if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) white.push(x);
    }
    // Interior runs of white, so a canvas with several dividers reports each.
    const runs = [];
    for (const x of white) {
      const last = runs[runs.length - 1];
      if (last && x === last.to + 1) last.to = x;
      else runs.push({ from: x, to: x });
    }
    return {
      disabled,
      active: document.querySelector('#splitsGroup button.active').dataset.value,
      w: cv.width, h: cv.height,
      runs: runs.map((r) => ({ from: r.from, to: r.to, w: r.to - r.from + 1,
                               centre: (r.from + r.to + 1) / 2 })),
    };
  }, [size, layout]);

  /* ---- the hero split, at both sizes it is offered on ---- */

  for (const [size, W] of [['wide', 2400], ['hd', 1920]]) {
    const hero = await shot(size, 'hero');
    const edge = Math.round(W * HERO);
    ok(hero.runs.length === 1 && hero.runs[0].centre === edge,
       `${size}: the hero split divides at ${edge} of ${W}, read off the canvas -> `
       + hero.runs.map((r) => r.centre).join(','));
    ok(hero.runs.length === 1 && hero.runs[0].w === 12,
       `${size}: and its divider is the same 12px every other layout draws -> `
       + (hero.runs[0] ? hero.runs[0].w : 'none'));

    const mirror = await shot(size, 'hero-right');
    const medge = W - edge;
    ok(mirror.runs.length === 1 && mirror.runs[0].centre === medge,
       `${size}: the mirror divides at ${medge}, so the wide panel is on the right -> `
       + mirror.runs.map((r) => r.centre).join(','));
  }

  // The mockup's own numbers, stated as themselves rather than derived, so the
  // record in the file and the card on screen can be compared by eye.
  const wide = await shot('wide', 'hero');
  ok(wide.w === 2400 && wide.runs[0] && wide.runs[0].centre === 1440,
     'the supplied mockup: 1440 + 960 on the 2400x1200 canvas');

  /* ---- and the four that were already here have not moved ---- */

  const even = await shot('wide', '2');
  ok(even.runs.length === 1 && even.runs[0].centre === 1200,
     'the even 2-split still divides at the midpoint -> ' + even.runs[0].centre);
  const three = await shot('wide', '3');
  ok(three.runs.length === 2 && three.runs[0].centre === 800 && three.runs[1].centre === 1600,
     'the 3-split still divides in thirds -> ' + three.runs.map((r) => r.centre).join(','));
  const four = await shot('wide', '4');
  ok(four.runs.length === 3 && four.runs.every((r, i) => r.centre === 600 * (i + 1)),
     'the 4-split still divides in quarters -> ' + four.runs.map((r) => r.centre).join(','));
  ok([even, three, four].every((s) => s.runs.every((r) => r.w === 12)),
     'and every one of those dividers is still 12px');

  /* ---- the square, which the hero splits are deliberately not offered on ---- */

  const sqHero = await shot('square', 'hero');
  ok(sqHero.disabled, 'the hero split is disabled on the square output');
  const sqMirror = await shot('square', 'hero-right');
  ok(sqMirror.disabled, 'and so is its mirror');
  ok(sqHero.active === '2',
     'choosing the square while a hero split is live falls back to 2-Split -> '
     + sqHero.active);

  // That restriction needs no rule of its own: SQUARE_ONLY_LAYOUT is '2', and
  // neither new id is '2'. This asserts the consequence rather than the cause,
  // which is what would catch a later layout being added without thinking
  // about the square.
  const sqAllowed = await page.evaluate(async () => {
    document.querySelector('#sizeGroup button[data-value="square"]').click();
    await new Promise((r) => setTimeout(r, 50));
    return [...document.querySelectorAll('#splitsGroup button')]
      .filter((b) => !b.disabled).map((b) => b.dataset.value);
  });
  ok(sqAllowed.length === 1 && sqAllowed[0] === '2',
     'the square offers exactly one layout, as it always has -> ' + sqAllowed.join(','));

  /* ---- the row the two buttons joined ---- */

  const row = await page.evaluate(() => {
    const g = document.getElementById('splitsGroup');
    const bs = [...g.querySelectorAll('button')];
    return {
      labels: bs.map((b) => b.textContent.trim()),
      clipped: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).length,
      spills: g.getBoundingClientRect().right
              > g.closest('.layout-panel').getBoundingClientRect().right + 1,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  ok(row.labels.length === 6
     && row.labels[1] === 'Hero-Split (Left)' && row.labels[2] === 'Hero-Split (Right)',
     'both hero buttons sit next to 2-Split, the other two-panel option -> '
     + row.labels.join(' | '));
  ok(!row.clipped && !row.spills && !row.pageOverflow,
     'and the row still fits its panel with nothing clipped');

  /* ---- a photograph lands in the panel it was put in, at both hero widths ---- */

  // A 1x1 of a known colour per panel, so which panel took which file can be
  // read off the canvas rather than inferred from the control that was used.
  const png = (hex) => {
    const c = hex.replace('#', '');
    return `data:image/svg+xml;base64,${Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">`
      + `<rect width="40" height="40" fill="#${c}"/></svg>`).toString('base64')}`;
  };
  const placed = await page.evaluate(async ([a, b]) => {
    document.querySelector('#sizeGroup button[data-value="wide"]').click();
    await new Promise((r) => setTimeout(r, 50));
    document.querySelector('#splitsGroup button[data-value="hero"]').click();
    await new Promise((r) => setTimeout(r, 50));
    const load = (url) => new Promise((res) => {
      const im = new Image(); im.onload = () => res(im); im.src = url;
    });
    const imgs = [await load(a), await load(b)];
    // Drop each file on its own slot, the route a writer uses.
    for (let i = 0; i < 2; i++) {
      const slot = document.querySelector(`.upload-slot[data-index="${i}"]`);
      const cv2 = document.createElement('canvas');
      cv2.width = 40; cv2.height = 40;
      cv2.getContext('2d').drawImage(imgs[i], 0, 0);
      const blob = await new Promise((r) => cv2.toBlob(r, 'image/png'));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], `p${i}.png`, { type: 'image/png' }));
      slot.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
    await new Promise((r) => setTimeout(r, 500));
    const cv = document.getElementById('canvas');
    const ctx = cv.getContext('2d');
    const at = (x) => { const d = ctx.getImageData(x, 600, 1, 1).data; return `${d[0]},${d[1]},${d[2]}`; };
    // Well inside each panel: the boundary is 1440.
    return { left: at(700), right: at(1900) };
  }, [png('#ff0000'), png('#0000ff')]);
  ok(placed.left === '255,0,0',
     'a file dropped on the first slot fills the 1440 panel -> ' + placed.left);
  ok(placed.right === '0,0,255',
     'and the second fills the 960 panel beside it -> ' + placed.right);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  await page.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
