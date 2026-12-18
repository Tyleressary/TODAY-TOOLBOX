// TODAY Franchises, and the Commercial Break card.
//
// Franchises is a WORKSPACE rather than a brand: it changes which styles its
// carousel offers and which drawer its series is kept in, and nothing else.
// So the checks are in two halves -- the card itself, measured against the
// two supplied 1200x1500 examples in canvas pixels, and the proof that the
// engine's other four styles and the other two workspaces cannot see it.
//
// The numbers below are read off EX1 (with an eyebrow) and EX2 (without):
// the ground is rgb(66,75,166), the coral box is x 65..925 from y190 and is
// 130 tall with the title alone, the white headline box is x 261..1169 with
// its foot on 1380, and the title's cap measures 58 -- which is what says
// 88px Black.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const FR = `${BASE}/social-templates/franchises/index.html`;
const TODAY = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const BLUE = [66, 75, 166];
const CORAL = [255, 112, 89];
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('CON: ' + m.text());
  });

  const open = async (url) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__card && window.__card.exportURL);
    await page.waitForTimeout(900);
  };
  const px = (x, y) => page.evaluate(([a, b]) => {
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(a, b, 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [x, y]);
  const layout = () => page.evaluate(() => {
    const l = window.__card.layout();
    return { coral: l.coralRect, head: l.headRect, well: l.well,
             arrow: l.arrow, overflow: l.overflow,
             blocks: l.blocks.map((b) => ({ name: b.name, n: b.lines.length,
                                            size: b.size, ink: b.inkHex })) };
  });

  /* ---- THE WORKSPACE ---- */

  await open(FR);
  const boot = await page.evaluate(() => ({
    brand: window.__brand.key,
    store: window.__brand.store,
    styles: window.__brand.styles.map((s) => s.key),
    style: window.__card.cardStyle(),
  }));
  ok(boot.brand === 'franchises' && boot.store === 'franchises',
     `its own workspace and its own drawer -> ${boot.brand} / ${boot.store}`);
  ok(boot.styles.join() === 'commercial',
     `Commercial Break is the style it offers -> ${boot.styles.join(', ')}`);

  // IT OPENS ON ONE, without being told. The engine's own default is the
  // headline card, so a workspace that does not offer one would otherwise
  // show the Commercial Break panel over a headline card -- which is what it
  // did until this was looked at on screen.
  ok(boot.style === 'commercial',
     `and a commercial card is what it OPENS on -> ${boot.style}`);
  const panels = await page.evaluate(() => ({
    commercial: !document.getElementById('panelCommercial').hidden,
    headline: !document.getElementById('panelHeadline').hidden,
  }));
  ok(panels.commercial && !panels.headline,
     `with its own panel on screen and no other -> ${JSON.stringify(panels)}`);

  // EVERY CONTROL IS REACHABLE. A group with no placement in the 24-column
  // grid is auto-placed in a single column under the shared Emphasis pair,
  // where the pointer finds Emphasis instead: measured, the Arrow checkbox
  // was unclickable. Hit-test each one rather than trust the layout.
  const buried = await page.evaluate(() => {
    const ids = ['cbEyebrowToggle', 'cbArrowToggle', 'cbPhotoPick'];
    return ids.filter((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit === el || el.contains(hit) || hit.contains(el));
    });
  });
  ok(buried.length === 0,
     `and every control answers the pointer${buried.length ? ' -> buried: ' + buried.join(', ') : ''}`);

  /* ---- THE CARD, AGAINST THE EXAMPLES ---- */

  const l1 = await layout();
  ok(near(await px(20, 20), BLUE, 3) && near(await px(1180, 1480), BLUE, 3),
     `the ground is the brand blue, corner to corner -> rgb(${(await px(20, 20)).join(',')})`);
  ok(l1.coral.x === 65 && l1.coral.w === 860 && l1.coral.y === 190,
     `the coral box is where the examples put it -> x${l1.coral.x} w${l1.coral.w} y${l1.coral.y}`);
  ok(near(await px(80, 300), CORAL, 3),
     'and it is drawn in the brand coral');
  ok(l1.head.x === 261 && l1.head.w === 908 && l1.head.y + l1.head.h === 1380,
     `the headline box is bottom-anchored on 1380 -> y${l1.head.y} h${l1.head.h}`);

  // The type: the eyebrow at 50 and both display blocks at 88, which is what
  // the brief specifies and what the examples' 58px cap confirms.
  const sizes = Object.fromEntries(l1.blocks.map((b) => [b.name, b.size]));
  ok(sizes.cbEyebrow === 50 && sizes.cbTitle === 88 && sizes.cbHead === 88,
     `eyebrow 50, title 88, headline 88 -> ${JSON.stringify(sizes)}`);
  const inks = Object.fromEntries(l1.blocks.map((b) => [b.name, b.ink]));
  ok(inks.cbEyebrow === '#ffffff' && inks.cbTitle === '#ffe477',
     `white eyebrow over a yellow title -> ${inks.cbEyebrow} / ${inks.cbTitle}`);

  /* ---- THE DEFAULT CARD IS A REGRESSION INVARIANT ---- */

  // The reference design, as the card draws it and as it exports. Changes
  // meant to preserve it must leave both byte-identical -- the headline's
  // balancing and its size ladder did, which is what says the template's own
  // card was not moved to fix somebody else's copy.
  const hashes = await page.evaluate(async () => {
    const h = async (buf) => {
      const b = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0'))
        .join('').slice(0, 16);
    };
    const px = document.getElementById('canvas').getContext('2d')
      .getImageData(0, 0, 1200, 1500).data;
    const bin = Uint8Array.from(atob(window.__card.exportURL().split(',')[1]),
                                (c) => c.charCodeAt(0));
    return { canvas: await h(px), file: await h(bin) };
  });
  ok(hashes.canvas === '62de9472d21943e4',
     `the default card's canvas pixels -> ${hashes.canvas}`);
  ok(hashes.file === 'd8cabae38f37a502',
     `and its exported bytes -> ${hashes.file}`);
  const refHead = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
    return { size: b.size, lines: b.lines };
  });
  ok(refHead.size === 88
     && refHead.lines.join(' | ')
        === 'Which Sarah J. Mass | Character would you | play? TKTKTKTKTK',
     `set at the brief's 88px in the reference's own three lines -> ${refHead.size}px, `
     + `${refHead.lines.join(' / ')}`);

  /* ---- THE EYEBROW IS OPTIONAL, AND THE BOX FOLLOWS IT ---- */

  const withEye = l1.coral.h;
  await page.click('#cbEyebrowToggle');
  await page.waitForTimeout(400);
  const l2 = await layout();
  ok(l2.coral.h < withEye && l2.coral.y === 190,
     `dropping the eyebrow shrinks the box from its FOOT, not its head `
     + `-> ${withEye} to ${l2.coral.h}, still from y190`);
  // EX2 measures 130 tall with the title alone. Equal padding is the brief's,
  // so this is the example's own number rather than a tolerance invented here.
  ok(Math.abs(l2.coral.h - 130) <= 6,
     `and lands on the example's own height -> ${l2.coral.h} against 130`);
  // AND THE PICTURE'S FRAME DOES NOT MOVE WITH IT. The composition is
  // layered over a fixed rect: the coral box hangs over the picture's top,
  // so a frame that followed the box would slide whenever the eyebrow came
  // and went. It did, until this was looked at.
  ok(JSON.stringify(l2.well) === JSON.stringify(l1.well),
     `while the picture's frame stays exactly where it was `
     + `-> ${JSON.stringify(l1.well)} / ${JSON.stringify(l2.well)}`);
  await page.click('#cbEyebrowToggle');
  await page.waitForTimeout(300);

  /* ---- THE HEADLINE GROWS UPWARD, AND STOPS AT FOUR LINES ---- */

  const type = async (html) => {
    await page.evaluate((t) => {
      const el = document.getElementById('edCbHead');
      el.innerHTML = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, html);
    await page.waitForTimeout(450);
    return layout();
  };
  const short = await type('One line only');
  const long = await type('Which Sarah J. Mass character would you choose to play in a '
                        + 'film adaptation and why exactly is that the one you picked');
  ok(short.head.y + short.head.h === 1380 && long.head.y + long.head.h === 1380,
     `its foot never moves -> ${short.head.y + short.head.h} / ${long.head.y + long.head.h}`);
  ok(long.head.y < short.head.y,
     `it grows UPWARD as the copy grows -> y${short.head.y} to y${long.head.y}`);
  const n = long.blocks.find((b) => b.name === 'cbHead').n;
  ok(n === 4 && long.overflow,
     `four lines is the ceiling, and copy past it is flagged -> ${n} lines, overflow ${long.overflow}`);

  /* ---- THE HEADLINE FILLS ITS BOX ---- */

  // Greedy wrapping packs each line and strands the rest, which in a box of
  // a fixed 908 shows as a ragged right edge. The headline is balanced
  // instead and may take a smaller size, so every line comes close to its
  // own measure. `fill` is the SHORTEST line against its own limit -- the
  // measure, less the arrow's room on the last line.
  const headFit = async (text) => {
    await page.evaluate((t) => {
      const el = document.getElementById('edCbHead');
      el.innerHTML = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
    await page.waitForTimeout(400);
    return page.evaluate(() => {
      const l = window.__card.layout();
      const b = l.blocks.find((x) => x.name === 'cbHead');
      const arrow = l.arrow ? b.size * 0.86 : 0;
      let worst = 1;
      b.lines.forEach((line, i) => {
        const lim = b.st.boxW - (i === b.lines.length - 1 ? arrow : 0);
        worst = Math.min(worst, window.__card.meme.measure(line, b.st, b.size) / lim);
      });
      return { size: b.size, lines: b.lines, fill: worst, over: l.overflow,
               note: document.getElementById('sizeNote').textContent.trim() };
    });
  };

  // A headline greedy wrapping leaves ragged: three lines at 88 with the
  // last at 61% of the measure. The ladder sets it in two full ones.
  const ragged = await headFit('Who would you cast as the lead in a remake');
  ok(ragged.size < 88 && ragged.fill >= 0.82,
     `ragged copy steps down to fill the box -> ${ragged.size}px, `
     + `${ragged.lines.length} lines, shortest ${(ragged.fill * 100).toFixed(0)}% of its measure`);

  // An orphan is exactly what this is for: at 88 this sets "Who inspired" /
  // "you most", the second line 48% of the measure.
  const orphan = await headFit('Who inspired you most');
  ok(orphan.lines.length === 1 && orphan.fill >= 0.82,
     `and an orphan word is pulled up onto one full line -> ${orphan.size}px, `
     + `${orphan.lines.join(' / ')}`);

  // AND NOTHING SHRINKS FOR NOTHING. Short copy cannot be filled at any
  // size -- every step down makes it narrower, not fuller -- so it keeps the
  // template's own 88.
  const brief = await headFit('Why?');
  ok(brief.size === 88,
     `copy that no size can fill keeps the brief's 88px -> ${brief.size}px`);

  // Past the floor the card warns rather than shrinking further, which is
  // the rule every other template here follows.
  const huge = await headFit('What is the single most unexpected thing that has ever '
    + 'happened to you on a live broadcast in all your years on the show');
  ok(huge.over && /Shorten headline/i.test(huge.note),
     `copy that fits at no size warns instead -> over=${huge.over}, note "${huge.note}"`);

  // THE CARET STAYS ON THE GLYPHS, which is the invariant every wrapping
  // change in this repository has to answer: the overlay is given the
  // canvas's own breaks, so a hit-test on each line's first character must
  // land on that character.
  const rewrapped = await headFit('Which co-star would you most want to be stranded '
    + 'on a desert island with');
  const caret = await page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbHead');
    const r = document.getElementById('canvas').getBoundingClientRect();
    const sx = r.width / 1200, sy = r.height / 1500;
    const out = [];
    let at = 0;
    for (let i = 0; i < b.lines.length; i++) {
      const rng = document.caretRangeFromPoint(
        r.left + (b.st.boxLeft + 12) * sx, r.top + (b.baselines[i] - b.size * 0.3) * sy);
      out.push({ want: at, got: rng ? rng.startOffset : -1 });
      at += b.lines[i].length + 1;
    }
    return out;
  });
  ok(caret.every((c) => Math.abs(c.got - c.want) <= 1),
     `and the caret lands within a character of each line's start -> `
     + caret.map((c) => `${c.got}/${c.want}`).join(' '));
  void rewrapped;

  await page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    el.innerHTML = 'Which Sarah J. Mass Character would you play? TKTKTKTKTK';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);

  /* ---- THE ARROW ---- */

  ok(long.arrow, 'the arrow is on by default');
  await page.click('#cbArrowToggle');
  await page.waitForTimeout(350);
  ok(!(await layout()).arrow, 'and it can be turned off');
  await page.click('#cbArrowToggle');
  await page.waitForTimeout(300);

  /* ---- THE PHOTO WELL ---- */

  // THE FRAME, measured off EX1 and EX2, which agree to the pixel: the
  // picture inks x 98..1101 and y 278..1344 in BOTH, with an eyebrow and
  // without. So it is the card's own 1000px measure, from 278 to the white
  // box's own foot less its padding.
  const l3 = await layout();
  const well = l3.well;
  ok(well.x === 100 && well.w === 1000,
     `the frame is the card's own 1000px measure -> x${well.x} w${well.w}`);
  ok(well.y === 278 && well.y + well.h === 1344,
     `and runs 278..1344, as both examples do -> ${well.y}..${well.y + well.h}`);

  /* ---- AND BOTH BOXES SIT IN FRONT OF IT ---- */

  ok(l3.coral.y + l3.coral.h > well.y,
     `the coral box hangs over the picture's top -> box foot ${l3.coral.y + l3.coral.h} `
     + `against frame top ${well.y}`);
  ok(l3.head.y < well.y + well.h && l3.head.y + l3.head.h > well.y + well.h,
     `and the headline box covers its foot and runs past it -> box ${l3.head.y}`
     + `..${l3.head.y + l3.head.h} against frame foot ${well.y + well.h}`);

  // EDITING CHROME NEVER REACHES THE FILE. An empty well is drawn with a
  // dashed edge so it reads as a place a photograph goes; the export renders
  // once without it. Sampled inside the well, above the headline box.
  const onScreen = await px(150, 600);
  const inFile = await page.evaluate(async () => {
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const d = c.getContext('2d').getImageData(150, 600, 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  ok(!near(onScreen, BLUE, 4) && near(inFile, BLUE, 6),
     `the empty well's chrome is on screen only -> screen rgb(${onScreen.join(',')}) `
     + `vs file rgb(${inFile.join(',')})`);

  /* ---- A PHOTOGRAPH GOES IN THROUGH THE FILE INPUT ---- */

  // Through the INPUT, not through the engine's own setter: the repository
  // has already shipped a picture the engine supported and nothing on screen
  // could add, because every check drove the setter directly.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFUlEQVR4nGP8z8DwnwEJMKEL'
    + 'jAoNTkEAFbwBAzBZU3sAAAAASUVORK5CYII=', 'base64');
  await page.setInputFiles('#cbPhotoFile',
    { name: 'shot.png', mimeType: 'image/png', buffer: png });
  await page.waitForTimeout(700);
  const filled = await px(150, 600);
  ok(!near(filled, BLUE, 6),
     `the well takes the file and is drawn -> rgb(${filled.join(',')})`);
  const opts = await page.evaluate(() => ({
    zoom: !document.getElementById('cbPhotoOpts').hidden,
    pick: document.getElementById('cbPhotoPick').textContent.trim(),
    remove: !document.getElementById('cbPhotoRemove').hidden,
  }));
  ok(opts.zoom && opts.remove && opts.pick === 'Replace',
     `and the controls follow it -> ${JSON.stringify(opts)}`);
  await page.click('#cbPhotoRemove');
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.getElementById('cbPhotoOpts').hidden),
     'Remove puts them away again');
  await page.setInputFiles('#cbPhotoFile',
    { name: 'shot.png', mimeType: 'image/png', buffer: png });
  await page.waitForTimeout(600);

  /* ---- THE CROP: THE PICTURE MOVES, THE FRAME NEVER DOES ---- */

  // A drag on the canvas inside the frame pans the photograph, which is the
  // meme panel's rule and the Cover card's before it. panBy() clamps to the
  // frame it is handed, so the picture cannot leave it.
  const box = await page.$eval('#canvas', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const crop = () => page.evaluate(() => window.__card.cbPhoto());
  const before = await crop();
  await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.5 - 70, box.y + box.h * 0.5 - 45, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const after = await crop();
  ok(after.panX !== before.panX && after.panY !== before.panY,
     `a drag on the card pans the picture -> ${after.panX.toFixed(3)}, ${after.panY.toFixed(3)}`);
  ok(JSON.stringify((await layout()).well) === JSON.stringify(well),
     'and the frame it is cropped inside has not moved');

  await page.$eval('#cbPhotoZoom', (el) => {
    el.value = '2';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  ok((await crop()).scaleMultiplier === 2, 'the zoom slider zooms in');
  await page.click('#cbPhotoReset');
  await page.waitForTimeout(300);
  const reset = await crop();
  ok(reset.scaleMultiplier === 1 && reset.panX === 0 && reset.panY === 0,
     `and Reset is the undo for the whole crop -> ${JSON.stringify(reset)}`);

  /* ---- AN EMPTY EYEBROW KEEPS ITS PLACE ---- */

  // placeEditable() falls back to `H - 200` for a block with no baselines,
  // and this layout was the one that gave an empty block no lines -- so
  // clearing the eyebrow sent its editable to the FOOT of the card, where
  // nothing could be typed back into it.
  await page.evaluate(() => {
    const el = document.getElementById('edCbEyebrow');
    el.innerHTML = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(450);
  const eye = await page.evaluate(() => {
    const l = window.__card.layout();
    return { top: parseFloat(getComputedStyle(document.getElementById('edCbEyebrow')).top),
             y0: l.coralRect.y, y1: l.coralRect.y + l.coralRect.h };
  });
  ok(eye.top > eye.y0 && eye.top < eye.y1,
     `an emptied eyebrow stays inside the coral box -> ${eye.top} in ${eye.y0}..${eye.y1}`);

  /* ---- AND THE COLOURS ARE THE TEMPLATE'S ---- */

  const colours = await page.evaluate(() => ({
    ground: !!document.getElementById('cbGroundRow'),
    box: !!document.getElementById('cbBoxRow'),
  }));
  ok(!colours.ground && !colours.box,
     `no colour control is offered -> ${JSON.stringify(colours)}`);

  /* ---- AND THE OTHER WORKSPACES CANNOT SEE IT ---- */

  await open(TODAY);
  const today = await page.evaluate(() => ({
    styles: window.__carousel ? null : null,
    tiles: [...document.querySelectorAll('.style-btn, .card-type-tile, [data-style-key]')]
      .map((b) => b.dataset.styleKey || b.textContent.trim()).filter(Boolean),
    brand: window.__brand || null,
    drawer: (window.__brand && window.__brand.store) || 'carousel-builder',
  }));
  ok(!today.brand && today.drawer === 'carousel-builder',
     `the Builder has no brand record and keeps its own drawer -> ${today.drawer}`);
  ok(!today.tiles.some((t) => /commercial/i.test(t)),
     `and does not offer Commercial Break -> ${today.tiles.join(', ') || '(none listed)'}`);
  // The engine still KNOWS the style -- it is the workspace that does not
  // list it -- so a card built elsewhere would still render.
  ok(await page.evaluate(() => {
    window.__card.setCardStyle('commercial');
    return window.__card.cardStyle();
  }) === 'commercial', 'though the engine itself still renders one');

  ok(errs.length === 0, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
