// The Cooking Club Cover: the grid, the seven photo tiles, the
// headline tile's composition, and the export.
//
// The grid is checked ON THE CANVAS rather than in the layout object, by
// scanning rows and columns of pixels for the runs the tiles make. A layout
// that agrees with itself proves nothing about "all seven photo tiles must
// have EXACTLY the same width and height".
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 940 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__food && window.__food.ready(), { timeout: 20000 });
  await page.evaluate(() => window.__carousel.setStyle('cover'));
  await page.waitForTimeout(500);

  await page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    const near3 = (p, r, gg, b, t) => Math.abs(p[0] - r) <= t && Math.abs(p[1] - gg) <= t
                                   && Math.abs(p[2] - b) <= t;
    window.T = {
      px: (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; },
      // the runs of a colour along a row or a column, as [start, end] pairs
      runs: (fixed, horizontal, kind) => {
        const n = horizontal ? 1200 : 1500;
        const hit = (i) => {
          const d = horizontal ? g.getImageData(i, fixed, 1, 1).data
                               : g.getImageData(fixed, i, 1, 1).data;
          const p = [d[0], d[1], d[2]];
          if (kind === 'grey') return near3(p, 189, 189, 189, 6);
          if (kind === 'coral') return near3(p, 255, 80, 60, 10);
          return !near3(p, 255, 255, 255, 4);      // anything that is not the paper
        };
        const out = [];
        let s = null;
        for (let i = 0; i < n; i++) {
          const h = hit(i);
          if (h && s === null) s = i;
          if (!h && s !== null) { out.push([s, i - 1]); s = null; }
        }
        if (s !== null) out.push([s, n - 1]);
        return out;
      },
      box: (x0, y0, x1, y1, test) => {
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        const w = x1 - x0;
        let ax = 1e9, ay = 1e9, bx = -1, by = -1;
        for (let y = 0; y < y1 - y0; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const p = [d[i], d[i + 1], d[i + 2]];
            const white = p[0] > 240 && p[1] > 240 && p[2] > 240;
            if (test === 'white' ? white : !white) {
              if (x < ax) ax = x; if (x > bx) bx = x;
              if (y < ay) ay = y; if (y > by) by = y;
            }
          }
        }
        return bx < 0 ? null : { x0: ax + x0, y0: ay + y0, x1: bx + x0, y1: by + y0,
                                 w: bx - ax + 1, h: by - ay + 1 };
      },
      solid: (n, w, h) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const q = c.getContext('2d');
        q.fillStyle = `hsl(${n * 47} 70% 40%)`;
        q.fillRect(0, 0, w, h);
        // a corner mark rather than a great white numeral: the suite samples
        // the middle of these tiles for "not the paper"
        q.fillStyle = `hsl(${n * 47} 70% 22%)`;
        q.fillRect(0, 0, Math.round(w / 6), Math.round(h / 6));
        return c.toDataURL('image/png');
      },
    };
  });

  const T = (fn, ...a) => page.evaluate(({ fn, a }) => window.T[fn](...a), { fn, a });
  const geom = await page.evaluate(() => {
    const g = window.__food.cover.geom;
    return { W: g.W, H: g.H, MARGIN: g.MARGIN, GUTTER: g.GUTTER, COL: g.COL, ROW: g.ROW,
             HEAD_W: g.HEAD_W, LOGO_W: g.LOGO_W, LOGO_H: g.LOGO_H, MIN: g.HEAD.min };
  });
  const L = () => page.evaluate(() => {
    const l = window.__food.cover.layout();
    return { size: l.size, lines: l.lines.map((x) => x.text), overflow: l.overflow,
             hidden: l.hidden, tile: l.tile, tiles: l.tiles, logo: l.logo,
             date: l.date && l.date.baseline, arrow: l.arrow, room: l.room, block: l.block };
  });

  /* ---- the grid, measured off the canvas ---- */

  ok(geom.COL === 360 && geom.ROW === 460 && geom.HEAD_W === 750
     && geom.MARGIN === 30 && geom.GUTTER === 30,
     `the grid is calculated from one margin and one gutter -> 30 + 3x360 + 2x30 = 1200 across, `
     + `30 + 3x460 + 2x30 = 1500 down, headline tile ${geom.HEAD_W}`);
  ok(geom.MARGIN + 3 * geom.COL + 2 * geom.GUTTER + geom.MARGIN === geom.W
     && geom.MARGIN + 3 * geom.ROW + 2 * geom.GUTTER + geom.MARGIN === geom.H,
     'and the two sums land exactly on the canvas, so nothing can accumulate');

  const topRow = await T('runs', 200, true, 'grey');
  const botRow = await T('runs', 1250, true, 'grey');
  // 530 is inside the middle row but above the lockup, so the scan crosses
  // the tile itself rather than the white type in it
  const midRow = await T('runs', 530, true, 'any');
  ok(topRow.length === 3 && topRow.every(([a, b]) => b - a + 1 === geom.COL),
     `the top row draws three tiles of one width -> ${topRow.map(([a, b]) => b - a + 1).join(', ')}`);
  ok(botRow.length === 3 && botRow.every(([a, b]) => b - a + 1 === geom.COL)
     && botRow.every(([a], i) => a === topRow[i][0]),
     `the bottom row matches it column for column -> starts ${botRow.map(([a]) => a).join(', ')} `
     + `against ${topRow.map(([a]) => a).join(', ')}`);
  ok(midRow.length === 2 && midRow[0][1] - midRow[0][0] + 1 === geom.HEAD_W
     && midRow[1][1] - midRow[1][0] + 1 === geom.COL,
     `the middle row is the headline tile and photo 4 -> ${midRow.map(([a, b]) => b - a + 1).join(' and ')}`);
  ok(midRow[0][0] === topRow[0][0] && midRow[0][1] === topRow[1][1],
     `and the headline tile starts on column 1 and ends on column 2 -> ${midRow[0][0]}..${midRow[0][1]} `
     + `against ${topRow[0][0]}..${topRow[1][1]}`);
  ok(midRow[1][0] === topRow[2][0] && midRow[1][1] === topRow[2][1],
     'with photo 4 square under photo 3');

  const hGaps = [topRow[1][0] - topRow[0][1] - 1, topRow[2][0] - topRow[1][1] - 1];
  ok(hGaps.every((g) => g === geom.GUTTER),
     `the horizontal gutters are identical -> ${hGaps.join(', ')}`);
  ok(topRow[0][0] === geom.MARGIN && 1199 - topRow[2][1] === geom.MARGIN,
     `and the outer margins match them -> ${topRow[0][0]} left, ${1199 - topRow[2][1]} right`);

  // x=50 is inside the first column but outside the centred type block
  const colLeft = await T('runs', 50, false, 'any');
  const colRight = await T('runs', 1000, false, 'any');
  ok(colLeft.length === 3 && colLeft.every(([a, b]) => b - a + 1 === geom.ROW),
     `down the first column the three rows are one height -> ${colLeft.map(([a, b]) => b - a + 1).join(', ')}`);
  ok(colRight.length === 3 && colRight.every(([a, b]) => b - a + 1 === geom.ROW)
     && colRight.every(([a], i) => a === colLeft[i][0]),
     `and the third column aligns with it row for row -> ${colRight.map(([a]) => a).join(', ')}`);
  const vGaps = [colLeft[1][0] - colLeft[0][1] - 1, colLeft[2][0] - colLeft[1][1] - 1];
  ok(vGaps.every((g) => g === geom.GUTTER) && vGaps[0] === hGaps[0],
     `the vertical gutters are the same number again -> ${vGaps.join(', ')}`);
  ok(colLeft[0][0] === geom.MARGIN && 1499 - colLeft[2][1] === geom.MARGIN,
     `and the top and bottom margins match -> ${colLeft[0][0]} and ${1499 - colLeft[2][1]}`);

  const l0 = await L();
  ok(l0.tiles.length === 7 && l0.tiles.every((t) => t.w === geom.COL && t.h === geom.ROW),
     `all seven photo tiles are one size -> ${l0.tiles.length} at ${geom.COL}x${geom.ROW}`);
  ok(l0.tile.w === 2 * geom.COL + geom.GUTTER && l0.tile.h === geom.ROW,
     `and the headline tile is two of them plus the gutter, one row tall -> `
     + `${l0.tile.w}x${l0.tile.h}`);

  /* ---- the lockup is the one the other cards draw ---- */

  const logoInk = await T('box', l0.tile.x, l0.logo.y - 4, l0.tile.x + l0.tile.w,
                          l0.logo.y + l0.logo.h + 2, 'white');
  ok(near(logoInk.w, geom.LOGO_W, 4),
     `the lockup is drawn at the size the other Cooking Club cards use -> ${logoInk.w}px `
     + `against ${geom.LOGO_W}`);
  const cx = l0.tile.x + l0.tile.w / 2;
  ok(near((logoInk.x0 + logoInk.x1) / 2, cx, 3),
     `centred in the tile -> ink centre ${Math.round((logoInk.x0 + logoInk.x1) / 2)} against ${cx}`);

  /* ---- the seven photographs ---- */

  await page.evaluate(async () => {
    for (let i = 0; i < 7; i++) await window.__food.cover.setPhoto(i, window.T.solid(i + 1, 900, 1200));
  });
  await page.waitForTimeout(700);
  const filled = await T('runs', 200, true, 'grey');
  ok(filled.length === 0, `with photos in, no tile is left grey -> ${filled.length} grey runs`);

  // every tile is covered corner to corner
  const corners = await page.evaluate(() => {
    const l = window.__food.cover.layout();
    const g = document.getElementById('canvas').getContext('2d');
    const white = (x, y) => { const d = g.getImageData(x, y, 1, 1).data;
                              return d[0] > 240 && d[1] > 240 && d[2] > 240; };
    let bare = 0;
    for (const t of l.tiles) {
      for (const [x, y] of [[t.x + 1, t.y + 1], [t.x + t.w - 2, t.y + 1],
                            [t.x + 1, t.y + t.h - 2], [t.x + t.w - 2, t.y + t.h - 2]]) {
        if (white(x, y)) bare++;
      }
    }
    return bare;
  });
  ok(corners === 0, `and every tile is filled to its corners -> ${corners} bare of 28`);

  // one photo at a time: editing tile 3 leaves the others alone
  const before = await T('px', 900, 200);
  await page.evaluate(() => window.__food.cover.setPanel(2, { scaleMultiplier: 2, quarter: 1 }));
  await page.waitForTimeout(300);
  const others = await page.evaluate(() => {
    const g = document.getElementById('canvas').getContext('2d');
    const at = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return `${d[0]},${d[1]},${d[2]}`; };
    return { one: at(200, 200), two: at(600, 200), five: at(200, 1250) };
  });
  const state = await page.evaluate(() => window.__food.cover.photos());
  ok(state[2].scaleMultiplier === 2 && state[2].quarter === 1
     && state[0].scaleMultiplier === 1 && state[0].quarter === 0,
     `each photo is edited on its own -> photo 3 zoomed and turned, photo 1 untouched`);
  ok(others.one !== '255,255,255' && others.two !== '255,255,255',
     'and its neighbours are undisturbed');

  await page.evaluate(() => window.__food.cover.clearPhoto(4));
  await page.waitForTimeout(300);
  const cleared = await T('px', 200, 1250);
  ok(near(cleared[0], 189, 6) && near(cleared[1], 189, 6),
     `clearing a photo puts its tile back to empty -> rgb(${cleared})`);
  const stillThere = await T('px', 600, 1250);
  ok(!(near(stillThere[0], 189, 6) && near(stillThere[1], 189, 6)),
     'and only that one');
  await page.evaluate(() => window.__food.cover.setPhoto(4, window.T.solid(5, 900, 1200)));
  await page.waitForTimeout(400);

  // a landscape photo still covers its portrait tile
  await page.evaluate(() => window.__food.cover.setPhoto(0, window.T.solid(1, 2000, 700)));
  await page.waitForTimeout(400);
  const wide = await page.evaluate(() => {
    const l = window.__food.cover.layout();
    const t = l.tiles[0];
    const g = document.getElementById('canvas').getContext('2d');
    const white = (x, y) => { const d = g.getImageData(x, y, 1, 1).data;
                              return d[0] > 240 && d[1] > 240 && d[2] > 240; };
    let bare = 0;
    for (let x = t.x + 1; x < t.x + t.w - 1; x += 7) {
      if (white(x, t.y + 1)) bare++;
      if (white(x, t.y + t.h - 2)) bare++;
    }
    return bare;
  });
  ok(wide === 0, `a landscape photograph still fills a portrait tile -> ${wide} bare samples`);

  /* ---- the headline tile's copy ---- */

  const short = await page.evaluate(async () => {
    window.__food.cover.setHeadline('Soup Season');
    await new Promise((r) => setTimeout(r, 250));
    const l = window.__food.cover.layout();
    return { n: l.lines.length, size: l.size, over: l.overflow };
  });
  ok(short.n === 1 && short.size === 90 && !short.over,
     `a short headline sets on one line at the full size -> ${short.size}px`);

  // And one that is short but too wide for the tile KEEPS that size and
  // takes a second line. With the swipe arrow under it there was 48px less
  // room, so the sweep used to shrink this one to about 70 to hold it on a
  // single line; the arrow is gone and the approved size wins instead.
  const wideShort = await page.evaluate(async () => {
    window.__food.cover.setHeadline('Weeknight Dinners');
    await new Promise((r) => setTimeout(r, 250));
    const l = window.__food.cover.layout();
    return { n: l.lines.length, size: l.size, over: l.overflow };
  });
  ok(wideShort.n === 2 && wideShort.size === 90 && !wideShort.over,
     `a wider one keeps the 90px and breaks in two -> ${wideShort.n} lines at `
     + `${wideShort.size}px`);

  const two = await page.evaluate(async () => {
    window.__food.cover.setHeadline('What To Cook Next Week');
    await new Promise((r) => setTimeout(r, 250));
    const l = window.__food.cover.layout();
    return { lines: l.lines.map((x) => x.text), size: l.size, over: l.overflow };
  });
  ok(two.lines.length === 2 && !two.over,
     `the default sets on two -> ${two.size}px, ${JSON.stringify(two.lines)}`);
  ok(two.lines[0] === 'What To Cook' && two.lines[1] === 'Next Week',
     'and the break is balanced rather than greedy, so no word is left alone on a line');

  const long = await page.evaluate(async () => {
    window.__food.cover.setHeadline(
      'What To Cook Next Week And The Week After That And Also Later On');
    await new Promise((r) => setTimeout(r, 250));
    const l = window.__food.cover.layout();
    return { n: l.lines.length, size: l.size, over: l.overflow, hidden: l.hidden,
             note: document.getElementById('sizeNote').textContent.trim() };
  });
  ok(long.size === geom.MIN,
     `a headline too long for the tile stops at the ${geom.MIN}px Social floor -> ${long.size}px`);
  ok(long.over && /⚠/.test(long.note) && /will not fit/.test(long.note),
     `and says so rather than shrinking past it -> "${long.note}"`);
  ok(long.hidden >= 1,
     `dropping whole lines rather than cutting through one -> ${long.hidden} line(s) left out`);

  // A THREE-line headline now fits outright, which is the whole of what
  // removing the arrow bought this tile: the warning used to offer hiding
  // it to buy a third line, and there is no longer anything to hide.
  const three = await page.evaluate(async () => {
    window.__food.cover.setHeadline('What To Cook Next Week Before The Holidays');
    await new Promise((r) => setTimeout(r, 250));
    const l = window.__food.cover.layout();
    return { n: l.lines.length, over: l.overflow, size: l.size, arrow: l.arrow };
  });
  ok(three.n === 3 && !three.over && three.arrow === undefined,
     `three lines fit with no arrow under them -> ${three.n} lines at ${three.size}px`);
  await page.evaluate(() => window.__food.cover.setHeadline('What To Cook Next Week'));
  await page.waitForTimeout(300);

  /* ---- the date ---- */

  const dates = [];
  for (const d of ['Dec 6', 'December 6–13', 'December 6–13, 2026 · Holiday Edition']) {
    const r = await page.evaluate(async (t) => {
      window.__food.cover.setDate(t);
      await new Promise((x) => setTimeout(x, 220));
      const l = window.__food.cover.layout();
      const g = document.getElementById('canvas').getContext('2d');
      // the date's ink must stay inside the tile
      const d = g.getImageData(l.tile.x, Math.round(l.date.baseline) - 34, l.tile.w, 44).data;
      let left = 1e9, right = -1;
      for (let y = 0; y < 44; y++) {
        for (let x = 0; x < l.tile.w; x++) {
          const i = (y * l.tile.w + x) * 4;
          if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) {
            if (x < left) left = x; if (x > right) right = x;
          }
        }
      }
      return { inside: left >= 0 && right <= l.tile.w - 1, w: right - left + 1,
               centred: Math.abs((left + right) / 2 - l.tile.w / 2) < 4 };
    }, d);
    dates.push(r);
  }
  ok(dates.every((d) => d.inside && d.centred),
     `the date stays centred inside the tile at every length -> widths `
     + `${dates.map((d) => d.w).join(', ')}`);
  await page.evaluate(() => window.__food.cover.setDate('December 6–13'));
  await page.waitForTimeout(250);

  /* ---- nothing overlaps ---- */

  const stack = await page.evaluate(() => {
    const l = window.__food.cover.layout();
    const headTop = l.lines.length ? l.lines[0].baseline - l.size : l.area.y;
    return { logoBottom: l.logo.y + l.logo.h, headTop, areaTop: l.area.y,
             areaBottom: l.area.y + l.area.h, dateBaseline: l.date.baseline,
             tileBottom: l.tile.y + l.tile.h, tileTop: l.tile.y };
  });
  ok(stack.logoBottom <= stack.areaTop && stack.areaBottom <= stack.dateBaseline
     && stack.dateBaseline < stack.tileBottom,
     'the lockup, the headline and the date stack without overlapping');

  /* ---- a photograph arrives: dropped, and previewed in its slot ---- */

  // Playwright cannot drop an operating-system file onto an element, so the
  // file and the DataTransfer are built in the page and dispatched as real
  // drag events -- which is what the handlers see either way.
  await page.evaluate(() => {
    for (let i = 0; i < 7; i++) window.__food.cover.clearPhoto(i);
    window.T.file = (url, name) => {
      const b = atob(url.split(',')[1]);
      const u = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return new File([u], name, { type: 'image/png' });
    };
    window.T.carry = (url, name) => {
      const dt = new DataTransfer();
      dt.items.add(window.T.file(url, name));
      return dt;
    };
    window.T.dropOnSlot = (i, url) => {
      const slot = document.querySelectorAll('.cover-slot')[i];
      const dt = window.T.carry(url, `slot${i}.png`);
      const ev = (k) => new DragEvent(k, { bubbles: true, cancelable: true, dataTransfer: dt });
      slot.dispatchEvent(ev('dragover'));
      const lit = slot.classList.contains('drag-over');
      slot.dispatchEvent(ev('drop'));
      return { lit, cleared: !slot.classList.contains('drag-over') };
    };
    window.T.cardEvent = (kind, x, y, url) => {
      const c = document.getElementById('canvas');
      const r = c.getBoundingClientRect();
      const dt = window.T.carry(url || window.T.solid(9, 60, 60), 'card.png');
      c.dispatchEvent(new DragEvent(kind, {
        bubbles: true, cancelable: true, dataTransfer: dt,
        clientX: r.left + x * r.width / 1200, clientY: r.top + y * r.height / 1500,
      }));
    };
  });
  await page.waitForTimeout(300);

  const empty = await page.evaluate(() => ({
    slots: document.querySelectorAll('.cover-slot').length,
    held: window.__food.cover.photos().filter(Boolean).length,
    picks: [...document.querySelectorAll('.cover-pick')].map((b) => b.textContent),
    framed: document.querySelectorAll('.cover-thumb-frame.has-image').length,
    inputs: document.querySelectorAll('.cover-file').length,
  }));
  ok(empty.slots === 7 && empty.held === 0 && empty.framed === 0 && empty.inputs === 7
     && empty.picks.every((t) => t === 'Add photo'),
     `an empty cover offers seven slots, each saying how to fill it -> `
     + `${empty.slots} slots, "${empty.picks[0]}", ${empty.framed} previews`);

  // tileAt is the geometry the drop and the pan hit-test share, so it is
  // checked at every tile's four corners rather than at its middle.
  const hit = await page.evaluate(() => {
    const g = window.__food.cover.geom;
    const at = window.__food.cover.tileAt;
    const t = g.tiles();
    const h = g.headTile();
    return {
      corners: t.map((q, i) => [[q.x, q.y], [q.x + q.w - 1, q.y], [q.x, q.y + q.h - 1],
                                [q.x + q.w - 1, q.y + q.h - 1]]
        .every(([x, y]) => at(x, y) === i)),
      head: at(h.x + 40, h.y + h.h / 2),
      margin: at(5, 5),
    };
  });
  ok(hit.corners.every(Boolean) && hit.head === -1 && hit.margin === -1,
     `every tile owns its own four corners, and the headline tile and the margin own `
     + `none -> ${hit.corners.filter(Boolean).length}/7, head ${hit.head}, margin ${hit.margin}`);

  const slotDrop = await page.evaluate(async () => {
    const r = window.T.dropOnSlot(2, window.T.solid(3, 900, 1200));
    await new Promise((res) => setTimeout(res, 600));
    return { ...r, held: window.__food.cover.photos().map((q) => !!q) };
  });
  ok(slotDrop.lit && slotDrop.cleared && slotDrop.held.join(',') === 'false,false,true,false,false,false,false',
     `a file dropped on slot 3 lights that slot and fills that photograph, and only `
     + `that one -> ${slotDrop.held.map((q, i) => (q ? i + 1 : null)).filter(Boolean).join('+') || 'none'}`);

  // The preview is drawn from the decoded photograph rather than from its
  // source URL, which loadInto() revokes: the check is that it shows the
  // same pixels the tile on the card does.
  const preview = await page.evaluate(() => {
    const slot = document.querySelectorAll('.cover-slot')[2];
    const cv = slot.querySelector('.cover-thumb');
    const d = cv.getContext('2d').getImageData(Math.round(cv.width / 2),
                                               Math.round(cv.height / 2), 1, 1).data;
    const t = window.__food.cover.geom.tiles()[2];
    const e = document.getElementById('canvas').getContext('2d')
      .getImageData(Math.round(t.x + t.w / 2), Math.round(t.y + t.h / 2), 1, 1).data;
    return {
      thumb: [d[0], d[1], d[2], d[3]], tile: [e[0], e[1], e[2]],
      ratio: +(cv.width / cv.height).toFixed(3),
      tileRatio: +(t.w / t.h).toFixed(3),
      pick: slot.querySelector('.cover-pick').textContent,
      framed: slot.querySelector('.cover-thumb-frame').classList.contains('has-image'),
    };
  });
  ok(preview.thumb[3] === 255
     && [0, 1, 2].every((i) => Math.abs(preview.thumb[i] - preview.tile[i]) <= 4)
     && Math.abs(preview.ratio - preview.tileRatio) <= 0.01,
     `the slot previews the photograph it holds, at the tile's own proportion -> thumb `
     + `rgb(${preview.thumb.slice(0, 3)}) against tile rgb(${preview.tile}), ${preview.ratio}`);
  ok(preview.framed && preview.pick === 'Replace',
     `and says it can be swapped at any time -> the button reads "${preview.pick}"`);

  // dropping on the CARD fills the tile under the pointer
  const cardDrop = await page.evaluate(async () => {
    const t = window.__food.cover.geom.tiles()[4];
    window.T.cardEvent('dragover', t.x + t.w / 2, t.y + t.h / 2);
    const g = document.getElementById('canvas').getContext('2d');
    const lit = g.getImageData(Math.round(t.x + t.w / 2), Math.round(t.y + t.h / 2), 1, 1).data;
    const other = window.__food.cover.geom.tiles()[5];
    const cold = g.getImageData(Math.round(other.x + other.w / 2),
                                Math.round(other.y + other.h / 2), 1, 1).data;
    window.T.cardEvent('drop', t.x + t.w / 2, t.y + t.h / 2, window.T.solid(5, 900, 1200));
    await new Promise((res) => setTimeout(res, 600));
    return { lit: [lit[0], lit[1], lit[2]], cold: [cold[0], cold[1], cold[2]],
             held: window.__food.cover.photos().map((q) => !!q) };
  });
  ok(cardDrop.held.join(',') === 'false,false,true,false,true,false,false',
     `a file dropped on the card goes to the tile under the pointer -> photographs `
     + `${cardDrop.held.map((q, i) => (q ? i + 1 : null)).filter(Boolean).join(' and ')}`);
  ok(cardDrop.lit[2] - cardDrop.lit[0] > 20 && Math.abs(cardDrop.cold[2] - cardDrop.cold[0]) <= 6,
     `and the card says WHICH tile while the file is over it, that one only -> `
     + `rgb(${cardDrop.lit}) against its neighbour's rgb(${cardDrop.cold})`);

  // the headline tile is not a photo tile, so a drop there changes nothing
  const headDrop = await page.evaluate(async () => {
    const h = window.__food.cover.geom.headTile();
    window.T.cardEvent('drop', h.x + 40, h.y + h.h / 2, window.T.solid(6, 900, 1200));
    await new Promise((res) => setTimeout(res, 600));
    return window.__food.cover.photos().filter(Boolean).length;
  });
  ok(headDrop === 2, `a drop on the headline tile is ignored -> still ${headDrop} photographs`);

  // The tint and its dashed edge are transient and must not be left on the
  // card. Measured on an EMPTY tile, where the grey is known and the only
  // thing that can colour it is the tint.
  const transient = await page.evaluate(async () => {
    const t = window.__food.cover.geom.tiles()[0];
    const g = document.getElementById('canvas').getContext('2d');
    const mid = [Math.round(t.x + t.w / 2), Math.round(t.y + t.h / 2)];
    // inside the first dash of the stroke, which starts at the path's own corner
    const edge = [Math.round(t.x + 12), Math.round(t.y + 3)];
    const at = (q) => { const d = g.getImageData(q[0], q[1], 1, 1).data; return [d[0], d[1], d[2]]; };
    window.T.cardEvent('dragover', mid[0], mid[1]);
    await new Promise((res) => setTimeout(res, 200));
    const onMid = at(mid), onEdge = at(edge);
    window.T.cardEvent('dragleave', mid[0], mid[1]);
    await new Promise((res) => setTimeout(res, 250));
    return { onMid, onEdge, offMid: at(mid), offEdge: at(edge) };
  });
  const grey = (p) => p.every((v) => Math.abs(v - 189) <= 4);
  ok(transient.onMid[2] - transient.onMid[0] > 20 && transient.onEdge[2] - transient.onEdge[0] > 30,
     `an empty tile under a file shows the wash and its dashed edge -> `
     + `rgb(${transient.onMid}) and rgb(${transient.onEdge})`);
  ok(grey(transient.offMid) && grey(transient.offEdge),
     `and both are gone the moment the file leaves -> back to rgb(${transient.offMid})`);

  const bar = await page.evaluate(() => [...document.querySelectorAll('#styleBar button')]
    .map((b) => b.textContent).join(','));
  ok(bar === 'Headline,Recipe,Cover', `the style is called Cover in the bar -> ${bar}`);

  /* ---- the card in the workspace, and the export ---- */

  const sizeOut = await page.evaluate(() => {
    const c = document.getElementById('canvas');
    return { w: c.width, h: c.height };
  });
  ok(sizeOut.w === 1200 && sizeOut.h === 1500,
     `the canvas is the Instagram one -> ${sizeOut.w}x${sizeOut.h}`);

  const exported = await page.evaluate(async () => {
    const url = window.__food.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const a = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = c.getContext('2d').getImageData(0, 0, 1200, 1500).data;
    let worst = 0;
    for (let i = 0; i < a.length; i += 4 * 97) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    return { worst, w: img.naturalWidth, h: img.naturalHeight };
  });
  ok(exported.w === 1200 && exported.h === 1500 && exported.worst <= 4,
     `and the exported file is the preview at that size -> ${exported.w}x${exported.h}, worst `
     + `sample ${exported.worst} levels apart`);

  // it is a card like any other: duplicate it and the copy stands alone
  await page.evaluate(() => window.__carousel.addCard('cover'));
  await page.waitForTimeout(400);
  const ids = await page.evaluate(() => window.__carousel.cards().map((c) => c.id));
  await page.evaluate((id) => window.__carousel.duplicateCard(id), ids[ids.length - 1]);
  await page.waitForTimeout(400);
  const cards = await page.evaluate(() => window.__carousel.cards().map((c) => c.style));
  ok(cards.filter((s) => s === 'cover').length >= 2,
     `the cover duplicates in the rail like any other card -> ${cards.join(' + ')}`);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
