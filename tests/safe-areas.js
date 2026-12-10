// Where a platform cuts a card, and the corner that is placed against it.
//
// This used to cover an on-screen Placement panel as well — guides, a crop
// preview and a question before a download. That was removed by request, so
// what is left is the part that still ships: the crop arithmetic, the
// measured proof that the Cooking Club lockup now sits inside the Instagram
// grid's cut line, and a check that no placement control or guide layer
// comes back by accident.
//
// The fault this was built for, measured rather than described: the profile
// grid draws a 4:5 card at 3:4, which keeps the full height and takes
// (1200 - 1500 * 3/4) / 2 = 37.5px off each side. The lockup's ink started
// at x=20, so 17.5px of the official mark was cut off in the grid, on both
// cards that draw the coral corner.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const SOCIAL = `${BASE}/social-templates/social-card/index.html`;
const FOOD = `${BASE}/social-templates/food/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

(async () => {
  const br = await chromium.launch();
  const errs = [];
  const open = async (url) => {
    const page = await (await br.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    page.on('pageerror', (e) => errs.push('JS: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => (window.__food && window.__food.ready && window.__food.ready())
      || (window.__card && window.__card.layout), { timeout: 20000 });
    await page.waitForTimeout(1000);
    return page;
  };

  const food = await open(FOOD);

  /* ---- the arithmetic, which is the part that must be provable ---- */

  const math = await food.evaluate(() => {
    const S = window.SafeAreas;
    const out = {};
    for (const p of S.PLACEMENTS) {
      const v = S.visible(p.id, 1200, 1500);
      out[p.id] = [v.x0, v.y0, v.x1, v.y1];
    }
    return out;
  });

  ok(math['ig-grid'].join() === '37.5,0,1162.5,1500',
     `the profile grid keeps the full height and 1125 of the width -> `
     + `x ${math['ig-grid'][0]}..${math['ig-grid'][2]}`);
  ok(math['ig-feed'].join() === '0,0,1200,1500' && math['fb-feed'].join() === '0,0,1200,1500',
     'both feeds show a 4:5 card whole, so they crop nothing');
  ok(math.none.join() === '0,0,1200,1500',
     'and "no placement" is the card exactly as it is exported');

  // The crop is DERIVED, not typed in, and BOTH branches of it are
  // reachable: the grid's 3:4 is PORTRAIT, so a square card is the wide one
  // there and loses its sides like the 4:5 card does; only a card taller
  // than 3:4 loses its top and bottom.
  const other = await food.evaluate(() => {
    const sq = window.SafeAreas.visible('ig-grid', 1080, 1080);       // square
    const tall = window.SafeAreas.visible('ig-grid', 1080, 1920);     // 9:16
    return { sq: [sq.x0, sq.y0, sq.x1, sq.y1], tall: [tall.x0, tall.y0, tall.x1, tall.y1] };
  });
  ok(other.sq.join() === '135,0,945,1080',
     `a square card in the same 3:4 grid loses 135 off each side -> `
     + `x ${other.sq[0]}..${other.sq[2]}`);
  ok(other.tall.join() === '0,240,1080,1680',
     `and a card TALLER than the grid loses its top and bottom instead -> `
     + `y ${other.tall[1]}..${other.tall[3]}`);

  /* ---- the fault it was built for ---- */

  const lockup = await food.evaluate(() => {
    const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 460, 460).data;
    let x0 = 1e9, y0 = 1e9, x1 = -1;
    for (let y = 0; y < 460; y++) {
      for (let x = 0; x < 460; x++) {
        const i = (y * 460 + x) * 4;
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y;
        }
      }
    }
    const core = window.FoodCore;
    return { x0, x1, y0, TRI: core.TRI, LOGO_X: core.LOGO_X, LOGO_W: core.LOGO_W,
             CLEAR: core.CORNER_CLEAR,
             crop: window.SafeAreas.visible('ig-grid', 1200, 1500).x0 };
  });
  ok(lockup.x0 > lockup.crop,
     `the Cooking Club lockup is wholly inside the grid's crop -> its ink starts at `
     + `${lockup.x0}, the crop line is ${lockup.crop} (it used to start at 20)`);
  ok(near(lockup.x0 - lockup.crop, lockup.CLEAR, 1) && near(lockup.y0, lockup.CLEAR, 1),
     `with the SAME clearance off the visible left edge as off the top -> `
     + `${(lockup.x0 - lockup.crop).toFixed(1)} and ${lockup.y0} against ${lockup.CLEAR}`);
  // The DRAWN box is 180; the ink inside it is a little narrower, because
  // the supplied artwork carries its own thin transparent edge.
  ok(lockup.LOGO_W === 180 && near(lockup.x1 - lockup.x0 + 1, 180, 4),
     `and the mark at its own size, not shrunk to fit -> ${lockup.LOGO_W}px box, `
     + `${lockup.x1 - lockup.x0 + 1}px of ink in it`);
  ok(lockup.TRI === 390,
     `the corner grew to hold it there -> ${lockup.TRI} legs, from 351`);

  // It is DERIVED from the table above, not typed into the corner: feeding
  // the pre-fix numbers back through the same expression returns the corner
  // this one replaced, which is what says it is the same rule.
  const derived = await food.evaluate(() => {
    const c = window.FoodCore;
    const crop = window.SafeAreas.visible('ig-grid', 1200, 1500).x0;
    const tri = (x) => x + c.LOGO_W + c.CORNER_CLEAR
      + c.LOGO_H * c.LOGO_DIAG_INK + c.CORNER_CLEAR * Math.SQRT2;
    return { logoX: c.LOGO_X, expect: Math.round(crop + c.CORNER_CLEAR),
             now: Math.round(tri(c.LOGO_X)), old: Math.round(tri(c.CORNER_CLEAR)) };
  });
  ok(derived.logoX === derived.expect && derived.now === 390 && derived.old === 352,
     `the lockup's x comes off the crop line -> ${derived.logoX}, and the same expression `
     + `gives ${derived.now} now and ${derived.old} at the old inset`);

  /* ---- and the on-screen panel is gone, from both workspaces ---- */

  for (const [name, page] of [['Cooking Club', food], ['Carousel Builder', await open(SOCIAL)]]) {
    const gone = await page.evaluate(() => ({
      guides: typeof window.SafeGuides,
      panel: document.querySelectorAll('.placement-panel, #placementSelect, #placementGuides').length,
      layer: document.querySelectorAll('.safe-layer').length,
      overStage: [...document.querySelectorAll('#stage > *')]
        .filter((n) => /safe|placement/i.test(n.className || '')).length,
    }));
    ok(gone.guides === 'undefined' && gone.panel === 0 && gone.layer === 0 && gone.overStage === 0,
       `${name}: no placement control and nothing drawn over the card`);
    if (page !== food) await page.close();
  }

  // The Social Card no longer reads the table at all, so it does not load it.
  const socialPage = await open(SOCIAL);
  const loaded = await socialPage.evaluate(() => ({
    areas: typeof window.SafeAreas,
    tags: [...document.querySelectorAll('script[src]')]
      .filter((s) => /safe-/.test(s.getAttribute('src'))).length,
  }));
  ok(loaded.areas === 'undefined' && loaded.tags === 0,
     'and the Carousel Builder does not load the placement table, having no use for it');
  await socialPage.close();

  const foodLoads = await food.evaluate(() => typeof window.SafeAreas);
  ok(foodLoads === 'object',
     'while the Cooking Club page does, because its corner is derived from it');
  await food.close();

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
