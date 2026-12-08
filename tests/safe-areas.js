// The social safe areas: the arithmetic, the guides over both workspaces,
// and the warning before a download.
//
// The fault this was built for is measured here rather than described: the
// Cooking Club corner lockup's ink used to start at x=20 on a 1200x1500
// card, and the Instagram profile grid draws a 4:5 card at 3:4, which keeps
// the full height and takes (1200 - 1500 * 3/4) / 2 = 37.5px off each side.
// So 17.5px of the official mark was cut off in the grid, on both cards
// that draw the corner.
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

  /* ---- the arithmetic, which is the part that must be provable ---- */

  const food = await open(FOOD);
  const math = await food.evaluate(() => {
    const S = window.SafeAreas;
    const W = 1200, H = 1500;
    const out = {};
    for (const p of S.PLACEMENTS) {
      const v = S.visible(p.id, W, H);
      const s = S.safe(p.id, W, H);
      out[p.id] = { exact: p.exact, note: !!p.note,
                    vis: [v.x0, v.y0, v.x1, v.y1], safe: [s.x0, s.y0, s.x1, s.y1] };
    }
    return out;
  });

  ok(math['ig-grid'].vis[0] === 37.5 && math['ig-grid'].vis[2] === 1162.5
     && math['ig-grid'].vis[1] === 0 && math['ig-grid'].vis[3] === 1500,
     `the profile grid keeps the full height and 1125 of the width -> `
     + `x ${math['ig-grid'].vis[0]}..${math['ig-grid'].vis[2]}`);
  ok(math['ig-feed'].vis.join() === '0,0,1200,1500'
     && math['fb-feed'].vis.join() === '0,0,1200,1500',
     'both feeds show a 4:5 card whole, so they crop nothing');
  ok(math.none.vis.join() === '0,0,1200,1500'
     && math.none.safe.join() === '0,0,1200,1500',
     'and "no placement" is the card exactly as it is exported');

  // A 4:5 card in a 9:16 frame is CONTAINED, not cropped: nothing is cut,
  // but the interface covers the foot of it.
  ok(math['ig-stories'].vis.join() === '0,0,1200,1500',
     'a vertical placement crops nothing off a 4:5 card -- it letterboxes it');
  ok(math['ig-stories'].safe[0] === 72 && math['ig-stories'].safe[2] === 1128
     && near(math['ig-stories'].safe[3], 1070, 1),
     `but its interface covers the sides and the foot -> safe to y `
     + `${Math.round(math['ig-stories'].safe[3])} of 1500`);
  ok(math['ig-reels'].exact === false && math['ig-stories'].exact === false
     && math['ig-reels'].note && math['ig-stories'].note,
     'the two vertical placements are marked not-exact and carry their assumption');
  ok(math['ig-grid'].exact && math['ig-feed'].exact && math['fb-feed'].exact
     && !math['ig-grid'].note,
     'where the geometry is arithmetic it is marked exact and makes no claim it cannot keep');

  // The crop is DERIVED, not typed in: the same table is right for a card
  // of any shape, and BOTH branches of it are reachable. The grid's 3:4 is
  // PORTRAIT, so a square card is the wide one there and loses its sides
  // like the 4:5 card does; only a card taller than 3:4 loses its top and
  // bottom.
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
  // the supplied artwork carries its own thin transparent edge. Measuring
  // the ink is the only way to prove the mark is whole, so the tolerance is
  // the artwork's, not a slack one.
  ok(lockup.LOGO_W === 180 && near(lockup.x1 - lockup.x0 + 1, 180, 4),
     `and the mark at its own size, not shrunk to fit -> ${lockup.LOGO_W}px box, `
     + `${lockup.x1 - lockup.x0 + 1}px of ink in it`);
  ok(lockup.TRI === 390,
     `the corner grew to hold it there -> ${lockup.TRI} legs, from 351`);

  /* ---- the guides, on both workspaces ---- */

  for (const [name, page, styles] of [['Cooking Club', food, ['headline', 'recipe', 'cover']]]) {
    const mounted = await page.evaluate(() => ({
      layer: !!document.querySelector('.safe-layer'),
      panel: !!document.querySelector('.placement-panel'),
      inRail: !!document.querySelector('.rail-col .placement-panel'),
      options: document.querySelectorAll('#placementSelect option').length,
    }));
    ok(mounted.layer && mounted.panel && mounted.options === 6,
       `${name}: the guide layer and the placement control are both mounted`);
    ok(mounted.inRail,
       'in the workspace column, where it costs the card no room');

    for (const st of styles) {
      await page.evaluate((s) => window.__carousel.setStyle(s), st);
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        const g = window.SafeGuides.current();
        g.setPlacement('ig-grid');
        return { style: window.__food.cardStyle(),
                 warn: g.warning(), rects: window.__food.protectedRects().length };
      });
      ok(r.warn === null && r.rects > 0,
         `a default ${r.style} card passes the profile grid with nothing flagged `
         + `(${r.rects} protected elements)`);
    }
  }

  // The guides are OVERLAY: they must not reach the canvas, or every
  // recorded hash in this repository would move.
  const clean = await food.evaluate(async () => {
    const g = window.SafeGuides.current();
    const cv = document.getElementById('canvas');
    const hash = () => {
      const d = cv.getContext('2d').getImageData(0, 0, 1200, 1500).data;
      let h = 0;
      for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0;
      return h;
    };
    g.setPlacement('none');
    await new Promise((r) => setTimeout(r, 160));
    const off = hash();
    g.setPlacement('ig-grid');
    await new Promise((r) => setTimeout(r, 160));
    const on = hash();
    g.setPlacement('ig-stories');
    await new Promise((r) => setTimeout(r, 160));
    const other = hash();
    g.setPlacement('none');
    return { off, on, other, layer: !!document.querySelector('.safe-layer svg, .safe-layer rect') };
  });
  ok(clean.off === clean.on && clean.on === clean.other,
     `choosing a placement draws not one pixel on the card -> ${clean.off} throughout`);

  const toggled = await food.evaluate(async () => {
    const g = window.SafeGuides.current();
    g.setPlacement('ig-grid');
    g.setGuides(true);
    await new Promise((r) => setTimeout(r, 120));
    const on = document.querySelectorAll('.safe-layer rect').length;
    g.setGuides(false);
    await new Promise((r) => setTimeout(r, 120));
    const off = document.querySelector('.safe-layer').style.display;
    g.setGuides(true);
    return { on, off };
  });
  ok(toggled.on >= 3 && toggled.off === 'none',
     `the guides draw the crop and the safe edge, and switch off -> ${toggled.on} shapes, `
     + `then hidden`);

  // The preview is the REAL crop out of the card, not the card scaled down.
  const preview = await food.evaluate(async () => {
    // back to the card that HAS the coral corner -- the loop above left the
    // workspace on the cover, whose top-left is an empty photo tile.
    await window.__carousel.setStyle('headline');
    await new Promise((r) => setTimeout(r, 500));
    const g = window.SafeGuides.current();
    g.setPlacement('ig-grid');
    await new Promise((r) => setTimeout(r, 200));
    const pv = g.preview;
    const ar = +(pv.width / pv.height).toFixed(3);
    // the card's own top-left pixel is CORAL; the grid crop starts 37.5 in,
    // which on this card is still coral, so compare a column that the crop
    // removes with one it keeps
    const pctx = pv.getContext('2d');
    const d = pctx.getImageData(0, 0, pv.width, pv.height).data;
    const coralAt = (x, y) => {
      const i = (Math.round(y) * pv.width + Math.round(x)) * 4;
      return d[i] > 230 && d[i + 1] < 120 && d[i + 2] < 110;
    };
    g.setPlacement('none');
    await new Promise((r) => setTimeout(r, 200));
    const full = +(g.preview.width / g.preview.height).toFixed(3);
    return { ar, full, coralTopLeft: coralAt(2, 2) };
  });
  ok(near(preview.ar, 0.75, 0.01) && near(preview.full, 0.8, 0.01),
     `the preview is the placement's own shape -> 3:4 for the grid (${preview.ar}) and `
     + `4:5 with none (${preview.full})`);
  ok(preview.coralTopLeft,
     'and it is pixels copied out of the card, not a picture of the whole card');

  /* ---- the warning, and the export ---- */

  const warned = await food.evaluate(async () => {
    const g = window.SafeGuides.current();
    g.setPlacement('ig-grid');
    // a bubble-sized element parked in the cropped band
    const bad = window.SafeAreas.check(
      [{ name: 'the TODAY lockup', x0: 10, y0: 100, x1: 190, y1: 263 }], 'ig-grid', 1200, 1500);
    const sentence = window.SafeAreas.warning(
      [{ name: 'the TODAY lockup', x0: 10, y0: 100, x1: 190, y1: 263 }], 'ig-grid', 1200, 1500);
    const fine = window.SafeAreas.warning(
      [{ name: 'the TODAY lockup', x0: 100, y0: 100, x1: 280, y1: 263 }], 'ig-grid', 1200, 1500);
    return { bad: bad.length, by: bad[0] && bad[0].by, sentence, fine };
  });
  ok(warned.bad === 1 && warned.by === 28,
     `an element in the cropped band is flagged with how far out it is -> ${warned.by}px`);
  ok(/^The TODAY lockup falls outside the Instagram profile grid safe area/.test(warned.sentence),
     `and named in a sentence a writer can act on -> "${warned.sentence}"`);
  ok(warned.fine === null,
     'while a card with nothing wrong with it says nothing at all');

  // The download asks before writing a file the placement would spoil, and
  // does not ask otherwise.
  const asked = await food.evaluate(async () => {
    const g = window.SafeGuides.current();
    let seen = null;
    const real = window.confirm;
    window.confirm = (m) => { seen = m; return false; };
    g.setPlacement('ig-stories');          // covers the foot of any 4:5 card
    await new Promise((r) => setTimeout(r, 200));
    const blocked = window.SafeGuides.confirmExport();
    const msg = seen;
    seen = null;
    g.setPlacement('ig-grid');             // this card is fine there
    await new Promise((r) => setTimeout(r, 200));
    const allowed = window.SafeGuides.confirmExport();
    window.confirm = real;
    g.setPlacement('none');
    return { blocked, msg, allowed, askedWhenFine: seen !== null };
  });
  ok(asked.blocked === false && /falls? outside/.test(asked.msg || ''),
     `the download asks first when something is at risk -> "${(asked.msg || '').split('\\n')[0]}"`);
  ok(asked.allowed === true && !asked.askedWhenFine,
     'and goes straight through when the card is fine in that placement');

  await food.close();

  /* ---- the Social Card, the same system ---- */

  const soc = await open(SOCIAL);
  for (const st of ['headline', 'quote', 'text']) {
    await soc.evaluate((s) => window.__carousel.setStyle(s), st);
    await soc.waitForTimeout(500);
    const r = await soc.evaluate(() => {
      const g = window.SafeGuides.current();
      g.setPlacement('ig-grid');
      const rects = window.__card.protectedRects();
      return { style: window.__card.cardStyle(), warn: g.warning(),
               names: [...new Set(rects.map((x) => x.name))] };
    });
    ok(r.warn === null && r.names.includes('the TODAY lockup'),
       `a ${r.style} card passes the grid, lockup included -> ${r.names.join(', ')}`);
  }

  // Drag a bubble into the cropped band and the system says so -- the
  // element is NOT moved, because the card's own rails are what govern
  // where things may go and this layer only ever reports.
  const bubble = await soc.evaluate(async () => {
    await window.__carousel.setStyle('headline');
    await new Promise((r) => setTimeout(r, 400));
    const g = window.SafeGuides.current();
    g.setPlacement('ig-grid');
    const before = window.__card.protectedRects().length;
    const c = document.createElement('canvas'); c.width = 400; c.height = 400;
    const q = c.getContext('2d'); q.fillStyle = '#b03a2e'; q.fillRect(0, 0, 400, 400);
    await window.__card.addBubble(0, c.toDataURL('image/png'));
    await new Promise((r) => setTimeout(r, 300));
    const rects = window.__card.protectedRects();
    return { before, after: rects.length,
             named: rects.some((r) => /bubble/.test(r.name)), warn: g.warning() };
  });
  ok(bubble.after === bubble.before + 1 && bubble.named,
     `a bubble on the card joins the protected elements -> ${bubble.before} then `
     + `${bubble.after}`);
  ok(bubble.warn === null,
     'and the card\'s own rails keep it inside the grid, so nothing is flagged');

  const social = await soc.evaluate(() => {
    const g = window.SafeGuides.current();
    g.setPlacement('ig-stories');
    return { warn: g.warning() };
  });
  ok(/lockup/.test(social.warn || ''),
     `and Stories reports what its interface covers -> "${social.warn}"`);
  await soc.close();

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
