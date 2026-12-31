// The Commercial Break QUOTE card -- Franchises' second card type.
//
// Everything here is measured off the three supplied 1200x1500 references,
// one per colour treatment, and they are the visual source of truth. They
// agree on every coordinate, which is what makes ONE master layout the right
// answer and what the geometry half of this file asserts: the quote box runs
// x 82..1153 with its foot on 1305, the eyebrow box is 494x68 at x71 hung off
// the box's upper-left, the bordered image is 322 wide at x832 from y66, the
// ground block starts at y976 and the lockup's ink is at the Title card's own
// x98. Where the three DISAGREED is where the inconsistencies were: the
// yellow reference's ground starts 14px lower and two of them move the
// lockup, so the master takes two-of-three and the Title card's own x.
//
// The second half is the mechanisms that are not geometry: the bounded size
// ladder and its floor, the hard refusal, the writer's own line breaks
// entered five different ways, the highlight, and the bordered image's one
// rail.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';

// REVEAL THE TAB THE CONTROL LIVES ON before clicking it. The card panel
// on the three Carousel Builder pages is three tabs now, so a control that
// belongs to the card may not be the one DRAWN -- Playwright waits for a box
// and times out. `__inspector.reveal()` opens the owning tab and is a no-op
// on a page without the inspector, so the same line is right everywhere.
const reveal = async (p, sel) => {
  await p.evaluate((s) => (window.__inspector ? window.__inspector.reveal(s) : null), sel);
  await p.waitForTimeout(120);
};
const FR = `${BASE}/social-templates/franchises/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const CHARCOAL = [54, 59, 67];
const YELLOW = [255, 228, 119];
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

// The reference's own numbers, in canvas pixels.
const REF = {
  // y1 is the fill's bottom EDGE; the reference's last inked row is 1305.
  box: { x: 82, y1: 1306, w: 1072 },
  // The eyebrow box is 95 deep and overlaps the white quote box by 31 -- the
  // first reading of 68 scanned a column that crossed that box and stopped
  // at its top. Its WIDTH fits the text, by request, where the references
  // keep a fixed 494.
  eye: { x: 71, h: 95, overlap: 31, pad: 45 },
  // One fixed frame, 322x485, with the artwork CONTAINED in it: the
  // references' 281x423 cover centred inside gives their 20 at the sides
  // and 31 at the top and foot.
  inset: { x: 832, top: 66, w: 322, h: 485, border: 20 },
  ground: 976,
  logoX: 98,
  size: 76,
  // THE COLUMN IS DERIVED, not written down: the left pad is 31 -- the right
  // pad itself -- plus however far the opening mark's ink reaches, so the
  // MARK lands on the same 31 and the first LETTER lands on the column every
  // line below it lands on. Measured at 76px with the template copy that is a
  // 70.08 pad and a 970.92 measure; with no mark at all it collapses to a
  // symmetric 31 and the full 1010. Neither is asserted as a literal -- what
  // is asserted is the 31, at every size and in both states.
  pad: 31,
  bare: 1072 - 31 * 2,
  // The template copy sets in five lines at the top of the ladder.
  lines: 5,
  // One highlighted phrase: 81 tall, which is the ascent plus one pad above
  // the ink and the same pad below the baseline.
  markH: 81,
};

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('CON: ' + m.text());
  });

  await page.goto(FR, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.exportURL);
  await page.waitForTimeout(900);
  // Through the CARD TYPE DROPDOWN rather than through the engine, because
  // the panels are the carousel's business: `setCardStyle()` alone changes
  // the card and leaves the Title card's controls on screen. The left
  // column's tiles are gone from this workspace -- see the franchise checks
  // at the foot of this file.
  await page.selectOption('#cardTypeSelect', 'cbquote');
  await page.waitForTimeout(500);

  const layout = () => page.evaluate(() => {
    const l = window.__card.layout();
    return { box: l.boxRect, eye: l.eyeRect, well: l.well, inset: l.inset,
             held: l.insetHeld, over: l.overflow, size: l.size,
             logoTop: l.logoTop,
             blocks: l.blocks.map((b) => ({ name: b.name, n: b.lines.length,
                                            size: b.size, lines: b.lines,
                                            ink: b.inkHex })) };
  });
  const px = (x, y) => page.evaluate(([a, b]) => {
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(a, b, 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [x, y]);
  const note = () => page.$eval('#sizeNote', (e) => e.textContent);
  const setQuote = async (html) => {
    await page.evaluate((h) => {
      const el = document.getElementById('edCbqQuote');
      el.innerHTML = h;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, html);
    await page.waitForTimeout(260);
  };
  // Every charcoal and every yellow run on one scan line, which is how the
  // geometry is read off the CANVAS rather than off the layout object.
  const bands = (colour) => page.evaluate((c) => {
    const cv = document.getElementById('canvas');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const hit = (i) => Math.abs(d[i] - c[0]) < 14 && Math.abs(d[i + 1] - c[1]) < 14
      && Math.abs(d[i + 2] - c[2]) < 14;
    const out = [];
    let run = null;
    for (let y = 0; y < cv.height; y++) {
      let a = null, z = null;
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        if (hit(i)) { if (a === null) a = x; z = x; }
      }
      if (a === null) { if (run) { out.push(run); run = null; } continue; }
      if (!run) run = { y0: y, y1: y, x0: a, x1: z };
      else { run.y1 = y; run.x0 = Math.min(run.x0, a); run.x1 = Math.max(run.x1, z); }
    }
    if (run) out.push(run);
    return out;
  }, colour);

  // The template copy, which two sections below set and vary.
  const PLAIN = '\u201cYour quote goes here and can extend to several lines. '
    + 'Highlight whichever words carry the most meaning in the answer.\u201d';

  /* ---------------- THE MASTER LAYOUT ---------------- */

  const L0 = await layout();
  ok(L0.box.x === REF.box.x && L0.box.w === REF.box.w
     && L0.box.y + L0.box.h === REF.box.y1,
     `the quote box is the reference's -> x${L0.box.x} w${L0.box.w} foot ${L0.box.y + L0.box.h}`);
  ok(L0.eye.x === REF.eye.x && L0.eye.h === REF.eye.h,
     `and the eyebrow box is the reference's 95 deep -> x${L0.eye.x} ${L0.eye.w}x${L0.eye.h}`);
  // THE EYEBROW IS HUNG OFF THE BOX and not placed: its foot sits 31 inside
  // the white box -- the coral is painted OVER it -- so the two travel
  // together however tall the box becomes. One number rather than a second
  // anchor to keep in step.
  ok(L0.eye.y + L0.eye.h - L0.box.y === REF.eye.overlap,
     `and overlaps the white box by ${L0.eye.y + L0.eye.h - L0.box.y}`);

  // CENTRED IN IT, measured on the letterforms rather than on the line box:
  // the words used to sit flush on the box's own foot, which is the fault
  // the brief reported. The box fits them too, with the same pad each side,
  // so the label keeps the card's single left edge.
  const eyeInk = await page.evaluate(({ r }) => {
    const c = document.getElementById('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = null, x1 = null, y0 = null, y1 = null;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const i = (y * c.width + x) * 4;
      if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) {
        if (x0 === null || x < x0) x0 = x; if (x1 === null || x > x1) x1 = x;
        if (y0 === null || y < y0) y0 = y; if (y1 === null || y > y1) y1 = y;
      }
    }
    return { L: x0 - r.x, R: r.x + r.w - 1 - x1, T: y0 - r.y, B: r.y + r.h - 1 - y1 };
  }, { r: L0.eye });
  ok(Math.abs(eyeInk.T - eyeInk.B) <= 1,
     `the eyebrow's ink is centred in its box -> ${eyeInk.T} above, ${eyeInk.B} below`);
  ok(Math.abs(eyeInk.L - eyeInk.R) <= 1 && Math.abs(eyeInk.L - REF.eye.pad) <= 1,
     `with the same pad each side -> ${eyeInk.L} and ${eyeInk.R}`);
  ok(L0.well.y === 0 && L0.well.w === 1200 && L0.well.h === REF.ground,
     `the photograph's well is the top of the card -> ${JSON.stringify(L0.well)}`);
  ok(L0.size === REF.size && L0.blocks[1].n === REF.lines,
     `the template copy sets at the top of the ladder -> ${L0.size}px, ${L0.blocks[1].n} lines`);

  // Read off the CANVAS: five charcoal lines in the box, all on one left edge,
  // which is what the ink alignment is for -- the pen would put each line
  // wherever its own first glyph carries its side bearing.
  const ink = (await bands(CHARCOAL)).filter((r) => r.y0 > L0.box.y && r.y1 < REF.box.y1);
  ok(ink.length === REF.lines, `and the canvas draws ${ink.length} of them`);
  // EVERY LINE INKS ON ONE EDGE -- except the first, whose opening mark
  // HANGS into the box's own padding. That is the whole point of the hang,
  // so line 1 is checked by its first LETTER rather than its first glyph.
  const lefts = ink.slice(1).map((r) => r.x0);
  ok(Math.max(...lefts) - Math.min(...lefts) <= 2,
     `every line but the first inks on one edge -> ${JSON.stringify(lefts)}`);
  const hang = await page.evaluate(({ y }) => {
    const c = document.getElementById('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const ch = (x, yy) => { const i = (yy * c.width + x) * 4;
      return Math.abs(d[i] - 54) < 16 && Math.abs(d[i + 1] - 59) < 16 && Math.abs(d[i + 2] - 67) < 16; };
    const runs = []; let st = null;
    for (let x = 60; x < 420; x++) {
      let hit = false;
      for (let dy = -60; dy <= 20; dy++) if (ch(x, y + dy)) { hit = true; break; }
      if (hit && st === null) st = x;
      if (!hit && st !== null) { runs.push([st, x - 1]); st = null; }
    }
    return runs;
  }, { y: Math.round((await page.evaluate(() => window.__card.layout()
       .blocks.find((b) => b.name === 'cbqQuote').baselines[0]))) });
  // The two strokes of the mark, then the first letter.
  const letter = hang[2] ? hang[2][0] : null;
  // THE MARK HANGS OUTSIDE THE TEXT COLUMN AND INSIDE THE BOX'S PADDING, which
  // is the whole rule. It is checked as a MEASURED GAP rather than as a range,
  // because the fault it replaced passed a range test: with a fixed 45 pad the
  // mark's ink sat on x 89 against a box edge of 82 -- seven pixels, against a
  // right pad of 31 -- which is inside the box and still pressed on it.
  ok(Math.abs(hang[0][0] - (REF.box.x + REF.pad)) <= 2,
     `the opening mark's ink keeps the right pad's own 31 -> ${hang[0][0] - REF.box.x}`);
  ok(Math.abs(letter - lefts[0]) <= 2,
     `and the first LETTER lines up with the lines below it -> ${letter} against ${lefts[0]}`);
  ok(Math.max(...ink.map((r) => r.x1)) <= REF.box.x + REF.box.w,
     'and no line reaches past the box');

  /* ---------------- THE COLUMN IS CONDITIONAL ---------------- */

  // THE LEFT PAD IS CONDITIONAL ON THE MARK BEING THERE, and these are the
  // assertions the rule rests on. The engine is asked nothing about its own
  // arithmetic: the FIRST VISIBLE GLYPH's ink is scanned off the canvas and
  // measured against the box's own left edge, which is the number a reader
  // judges. It must be the right pad's 31 whether that glyph is a quotation
  // mark hanging outside the text column or the first letter of unquoted copy
  // sitting on it, at every size, in every treatment.
  const firstInk = () => page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbqQuote');
    if (!b.baselines.length) return null;
    const cv = document.getElementById('canvas');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const ink = (x, y) => { const i = (y * cv.width + x) * 4;
      return Math.abs(d[i] - 54) < 20 && Math.abs(d[i + 1] - 59) < 20
          && Math.abs(d[i + 2] - 67) < 20; };
    const scan = (bl) => {
      for (let x = 60; x < cv.width; x++)
        for (let dy = -Math.round(b.size); dy <= Math.round(b.size * 0.3); dy++)
          if (ink(x, Math.round(bl) + dy)) return x;
      return null;
    };
    const rows = b.baselines.map(scan).filter((v) => v !== null);
    return { gap: rows.length ? rows[0] - l.boxRect.x : null,
             rows, size: b.size, n: b.lines.length,
             pad: Math.round((b.st.boxLeft - l.boxRect.x) * 100) / 100,
             measure: Math.round(b.st.boxW * 100) / 100 };
  });

  const QUOTED = PLAIN;
  const BARE = PLAIN.replace(/[\u201c\u201d]/g, '');
  const COND = [
    ['the template copy, quoted', QUOTED, true],
    ['the same copy with no marks at all', BARE, false],
    ['a one-line quote', '\u201cOne short line.\u201d', true],
    ['a one-line sentence, unquoted', 'One short line.', false],
    ['a single quotation mark', '\u2018Set in single marks instead.\u2019', true],
    ['a manual break after the mark', '\u201cFirst piece here\nand a second after the break.\u201d', true],
    ['a highlight across the first line', QUOTED.replace('Your quote', '<mark>Your quote</mark>'), true],
  ];
  for (const [what, html, quoted] of COND) {
    await setQuote(html);
    const f = await firstInk();
    ok(Math.abs(f.gap - REF.pad) <= 2,
       `${what}: the first visible glyph keeps 31 off the box -> ${f.gap}`);
    // The pad itself is the consequence, not the goal: with a mark it is 31
    // plus that mark's reach, and with none it is the bare 31 and the measure
    // is the full width the box had before the hang existed.
    if (quoted) {
      ok(f.pad > REF.pad + 10 && f.measure < REF.bare,
         `   and the column has moved in for the mark -> pad ${f.pad}, measure ${f.measure}`);
    } else {
      ok(f.pad === REF.pad && f.measure === REF.bare,
         `   and NOTHING is reserved for a mark that is not there -> pad ${f.pad}, measure ${f.measure}`);
    }
  }

  // AN EMPTY BLOCK TAKES THE NO-MARK COLUMN. Its placeholder carries no mark,
  // and reserving a hang for one nobody typed is exactly what the rule forbids.
  await setQuote('');
  const blank = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbqQuote');
    return { pad: Math.round(b.st.boxLeft - 82), measure: Math.round(b.st.boxW) };
  });
  ok(blank.pad === REF.pad && blank.measure === REF.bare,
     `an empty block reserves nothing for a mark either -> ${JSON.stringify(blank)}`);

  // IT MOVES IN REAL TIME, which is the half of this that a writer sees: the
  // same copy, the mark deleted and typed back, gives the wide column and then
  // the narrow one again -- and the wrap is recalculated with it rather than
  // the old breaks being kept.
  await setQuote(QUOTED);
  const q1 = await firstInk();
  await setQuote(BARE);
  const b1 = await firstInk();
  await setQuote(QUOTED);
  const q2 = await firstInk();
  ok(q1.measure === q2.measure && q1.pad === q2.pad,
     `deleting the mark and typing it back returns the same column -> ${q2.pad}`);
  ok(b1.measure > q1.measure && Math.abs(b1.gap - q1.gap) <= 2,
     `and the unquoted state is wider by the mark's own reach, on the same edge`
     + ` -> ${b1.measure} against ${q1.measure}, gaps ${b1.gap}/${q1.gap}`);


  // THE MARK COSTS THE MEASURE, AND AT THE FLOOR THAT CAN BE REFUSED. Adding
  // an opening mark narrows the column by its own reach -- about 41px at 76 --
  // so a quote that is already at the bottom of the ladder can be tipped over
  // the ceiling by a keystroke that adds no word at all. The ladder's eight
  // steps absorb it everywhere else: searched over a growing corpus, the only
  // copy for which the two forms differ is copy the FLOOR is already holding
  // (this one sets at 64px bare and would need 62 and a twelfth line quoted).
  //
  // The card's own hard floor is what answers it, unchanged: the edit is
  // refused, not one pixel moves, and deleting can only shorten so the writer
  // can always edit their way back out.
  const TIPPING = ('A long answer that keeps going so the box climbs toward the ceiling. '
    .repeat(3) + 'and '.repeat(35)).trim() + '.';
  await setQuote(TIPPING);
  const fitsBare = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbqQuote');
    return { size: b.size, n: b.lines.length, pad: Math.round(b.st.boxLeft - 82),
             note: document.getElementById('sizeNote').textContent };
  });
  ok(fitsBare.note === '' && fitsBare.pad === REF.pad,
     `unquoted, this copy fits on the bare column -> ${fitsBare.size}px, ${fitsBare.n} lines`);
  await setQuote(`\u201c${TIPPING}\u201d`);
  const tipped = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbqQuote');
    return { size: b.size, n: b.lines.length, pad: Math.round(b.st.boxLeft - 82),
             note: document.getElementById('sizeNote').textContent,
             text: document.getElementById('edCbqQuote').textContent.charAt(0) };
  });
  ok(tipped.note === '\u26a0Shorten quote.' && tipped.size === fitsBare.size
     && tipped.n === fitsBare.n && tipped.pad === REF.pad && tipped.text !== '\u201c',
     `and typing the marks in is REFUSED at the floor, changing nothing -> ${tipped.note}`);
  await setQuote(TIPPING);
  ok((await note()) === '', 'deleting them again always passes');
  // Put the template copy back: the sections below read the card's own
  // geometry, and a long quote has grown the white box up the card.
  await setQuote(PLAIN);

  /* ---------------- THE THREE TREATMENTS ---------------- */

  // THE PRESET IS FIVE COLOURS AND A LOCKUP, NEVER A LAYOUT. The references
  // are identical to the pixel across the three, so this is the brief's own
  // test: changing treatment must change no coordinate at all.
  const geom = (l) => JSON.stringify([l.box, l.eye, l.well, l.size]);
  const shots = {};
  for (const c of ['blue', 'yellow', 'coral']) {
    await reveal(page, `#cbColourRow button[data-v="${c}"]`); await page.click(`#cbColourRow button[data-v="${c}"]`);
    await page.waitForTimeout(240);
    shots[c] = { geom: geom(await layout()), ground: await px(20, 1400),
                 eyebox: await px(80, L0.eye.y + 10), quotebox: await px(120, 1290) };
  }
  ok(shots.blue.geom === shots.yellow.geom && shots.blue.geom === shots.coral.geom,
     'the colour changes no geometry whatever');
  ok(near(shots.blue.ground, [66, 76, 167], 3)
     && near(shots.yellow.ground, [255, 228, 119], 3)
     && near(shots.coral.ground, [255, 112, 89], 3),
     'each preset grounds the card in its own colour');
  ok(near(shots.blue.eyebox, [255, 112, 89], 3)
     && near(shots.yellow.eyebox, [66, 76, 167], 3)
     && near(shots.coral.eyebox, [255, 228, 119], 3),
     "and the eyebrow box takes the preset's box colour, as all three references do");
  ok(near(shots.blue.quotebox, [255, 255, 255], 2)
     && near(shots.yellow.quotebox, [255, 255, 255], 2)
     && near(shots.coral.quotebox, [255, 255, 255], 2),
     'the quote box is white under every one');
  await reveal(page, '#cbColourRow button[data-v="blue"]'); await page.click('#cbColourRow button[data-v="blue"]');
  await page.waitForTimeout(240);

  /* ---------------- THE LADDER AND THE FLOOR ---------------- */

  // THE BOX GROWS UPWARD FROM A FIXED FOOT, which is the one way this card
  // differs from the Title card, whose boxes fit their longest line.
  const grew = [];
  for (const q of ['\u201cShort.\u201d',
                   '\u201cA rather longer answer than that one was.\u201d',
                   '\u201cThe answer ran on for a good while, long enough to need '
                     + 'several lines of the card to say what it had to say.\u201d']) {
    await setQuote(q);
    const l = await layout();
    grew.push([l.blocks[1].n, l.box.y, l.box.y + l.box.h, l.size]);
  }
  ok(grew.every((g) => g[2] === REF.box.y1),
     `the foot never moves -> ${JSON.stringify(grew.map((g) => g[2]))}`);
  ok(grew[0][1] > grew[1][1] && grew[1][1] > grew[2][1],
     `and the top climbs with the copy -> ${JSON.stringify(grew.map((g) => g[1]))}`);

  // PAST THE FLOOR THE EDIT IS REFUSED, not shrunk and not clipped -- the
  // mechanism the text card and the meme captions already use. Deleting can
  // only shorten, so it always passes and the writer can edit back out.
  const long = '\u201c' + 'The answer went on and on and on at very great length indeed. '.repeat(8) + '\u201d';
  const before = await layout();
  await setQuote(long);
  const after = await layout();
  ok(geom(before) === geom(after),
     'an edit that will not fit changes nothing at all, not one pixel');
  ok(/Shorten quote\.?/.test(await note()),
     `and the card says so -> ${JSON.stringify(await note())}`);
  await setQuote('\u201cBack to something short.\u201d');
  ok((await note()) === '', 'the warning clears on the first edit that fits');

  // A card LOADED past the limit is not an edit and is not refused: there
  // the ladder's floor and the ceiling are what keep it off the photograph.
  await page.evaluate((h) => {
    const st = window.__card.getState();
    st.text.cbqQuote = h;
    window.__card.setState(st);
  }, long);
  await page.waitForTimeout(300);
  const loaded = await layout();
  ok(loaded.size === 62 && loaded.over,
     `a loaded over-long quote is set at the floor and flagged -> ${loaded.size}px, over ${loaded.over}`);

  /* ---------------- THE WRITER'S OWN LINE BREAKS ---------------- */

  // THE SAME CONTENT AND THE SAME INTENTIONAL BREAKS MUST PRODUCE THE SAME
  // LINES HOWEVER THEY WERE ENTERED. This is the invariant at the head of
  // CLAUDE.md, and the regression it was written for was on this very card.
  const COPY = '\u201cOne line here\nand a second one\nand a third.\u201d';
  const setAndRead = async (how) => {
    await page.evaluate(() => {
      const el = document.getElementById('edCbqQuote');
      el.innerHTML = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(120);
    if (how === 'loaded') {
      await page.evaluate((h) => {
        const st = window.__card.getState();
        st.text.cbqQuote = h;
        window.__card.setState(st);
      }, COPY);
    } else if (how === 'typed') {
      await page.click('#edCbqQuote');
      for (const ch of COPY) {
        if (ch === '\n') await page.keyboard.press('Enter');
        else await page.keyboard.type(ch);
      }
      await page.click('#canvas', { position: { x: 10, y: 10 } });
    } else {
      // Pasted whole, through the engine's own paste handler.
      await page.click('#edCbqQuote');
      await page.evaluate((h) => {
        const el = document.getElementById('edCbqQuote');
        const dt = new DataTransfer();
        dt.setData('text/plain', h);
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt,
                                                       bubbles: true, cancelable: true }));
      }, COPY);
      await page.click('#canvas', { position: { x: 10, y: 10 } });
    }
    await page.waitForTimeout(320);
    const l = await layout();
    return JSON.stringify([l.blocks[1].lines, l.size, l.box.y]);
  };
  const byLoad = await setAndRead('loaded');
  const byType = await setAndRead('typed');
  const byPaste = await setAndRead('pasted');
  ok(byLoad === byType, `typed and loaded set identically -> ${byType}`);
  ok(byPaste === byLoad, `and so does a paste -> ${byPaste}`);
  // Saved and reopened is the fifth route, and the record must carry the
  // WRITER's breaks and never the canvas's.
  const round = await page.evaluate(() => {
    const st = window.__card.getState();
    window.__card.setState(st);
    return window.__card.getState().text.cbqQuote;
  });
  await page.waitForTimeout(300);
  ok((await layout()).blocks[1].lines.join('|') === JSON.parse(byLoad)[0].join('|'),
     'and saving and reopening changes nothing');
  ok((round.match(/\n/g) || []).length === 2,
     `the record holds the two breaks the writer typed and no others -> ${JSON.stringify(round)}`);

  /* ---------------- THE HIGHLIGHT ---------------- */

  // A third emphasis FLAG, `EM_MARK`. It is the one that does not change the
  // face -- it paints a rectangle behind the words -- so every advance must
  // be identical to the same copy unhighlighted. That is what keeps the
  // wrapping, the measuring and the caret exactly where they were.
  await setQuote(PLAIN);
  const plainInk = (await bands(CHARCOAL)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1)
    .map((r) => [r.x0, r.x1]);
  await setQuote(PLAIN.replace('whichever', '<mark>whichever</mark>'));
  const markInk = (await bands(CHARCOAL)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1)
    .map((r) => [r.x0, r.x1]);
  ok(JSON.stringify(plainInk) === JSON.stringify(markInk),
     `a highlight moves no glyph -> ${JSON.stringify(markInk)}`);
  const one = await bands(YELLOW);
  const inBox = one.filter((r) => r.y0 > 860 && r.y1 < REF.box.y1);
  ok(inBox.length === 1 && Math.abs((inBox[0].y1 - inBox[0].y0 + 1) - REF.markH) <= 1,
     `one band, the reference's own height -> ${JSON.stringify(inBox)}`);
  // PADDED ON THE LETTERFORMS, so the white either end of the phrase reads
  // the same. On the run's ADVANCE the two gaps differ by each end glyph's
  // own side bearing, which is what the brief reports.
  const gaps = await page.evaluate(({ b }) => {
    const c = document.getElementById('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let a = null, z = null;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      const i = (y * c.width + x) * 4;
      if (Math.abs(d[i] - 54) < 16 && Math.abs(d[i + 1] - 59) < 16 && Math.abs(d[i + 2] - 67) < 16) {
        if (a === null || x < a) a = x; if (z === null || x > z) z = x;
      }
    }
    return { L: a - b.x0, R: b.x1 - z };
  }, { b: inBox[0] });
  ok(Math.abs(gaps.L - gaps.R) <= 1,
     `with the same white at each end of the phrase -> ${gaps.L} and ${gaps.R}`);

  // TWO PHRASES are two bands; a phrase that WRAPS is one band per line,
  // which is what makes a highlight follow the words rather than the block.
  await setQuote(PLAIN.replace('Your quote', '<mark>Your quote</mark>')
    .replace('meaning', '<mark>meaning</mark>'));
  const two = (await bands(YELLOW)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1);
  ok(two.length === 2, `two phrases draw two bands -> ${two.length}`);
  await setQuote(PLAIN.replace('Highlight whichever words carry the most meaning',
                               '<mark>Highlight whichever words carry the most meaning</mark>'));
  const wrap = await page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbqQuote');
    return b.flags.map((f) => (f || []).filter((x) => x & 4).length);
  });
  ok(wrap.filter((n) => n > 0).length >= 2,
     `a wrapping phrase marks characters on more than one line -> ${JSON.stringify(wrap)}`);

  // It is the card's CONTENT, so it survives the record and reaches the file.
  const kept = await page.evaluate(() => {
    const st = window.__card.getState();
    window.__card.setState(st);
    return window.__card.getState().text.cbqQuote;
  });
  await page.waitForTimeout(300);
  ok(/<mark>/.test(kept), 'and a highlight survives save and reopen');

  // ON THE CHARCOAL COPY AND NOWHERE ELSE, which NARROWS this card: the gate
  // was `isCbQuote()` for the whole of it, so the eyebrow could be
  // highlighted too -- white type on yellow, which measures 1.26:1. The
  // eligible block is DERIVED from `inkHex`, the colour the canvas actually
  // fills it with, so this card's own answer comes out of its own layout and
  // the three presets need no list.
  await setQuote(PLAIN);
  const markOn = async (id) => {
    await page.evaluate((x) => {
      const el = document.getElementById(x);
      el.focus();
      const sel = getSelection(); const r = document.createRange();
      r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
    }, id);
    await page.waitForTimeout(140);
    return page.$eval('#markBtn', (b) => ({ off: b.disabled, why: b.title }));
  };
  const onQuote = await markOn('edCbqQuote');
  const onEyebrow = await markOn('edCbqEyebrow');
  ok(!onQuote.off && onEyebrow.off,
     'the quote can be highlighted and the eyebrow can no longer be'
     + ` -> quote ${!onQuote.off}, eyebrow ${!onEyebrow.off}`);
  ok(/charcoal/.test(onEyebrow.why),
     `and the button says why -> \u201c${onEyebrow.why}\u201d`);

  // NOTHING IS LOST FROM A CARD THAT ALREADY CARRIES ONE -- RICH_TAG keeps
  // <mark> on every block regardless, so the markup survives; it simply is
  // not painted where the yellow would be illegible. The DRAWING PASS reads
  // the same predicate the button does, which is what makes that true.
  await page.evaluate(() => {
    const st = window.__card.getState();
    st.text.cbqEyebrow = 'The <mark>answer</mark>';
    window.__card.setState(st);
  });
  await page.waitForTimeout(340);
  const eyeKept = await page.evaluate(() => window.__card.getState().text.cbqEyebrow);
  const eyeBands = (await bands(YELLOW)).filter((r) => r.y1 < 860);
  ok(/<mark>/.test(eyeKept) && eyeBands.length === 0,
     `an eyebrow's own <mark> is kept and never painted -> markup ${/<mark>/.test(eyeKept)},`
     + ` ${eyeBands.length} bands above the quote box`);
  await page.evaluate(() => {
    const st = window.__card.getState();
    st.text.cbqEyebrow = 'The answer';
    window.__card.setState(st);
  });
  await page.waitForTimeout(320);

  /* ---------------- THE BORDERED IMAGE ---------------- */

  await setQuote(PLAIN);
  ok((await layout()).inset === null, 'with no image there is no frame at all');

  // ONE FIXED FRAME, three shapes, each shown WHOLE: the frame never changes
  // size, and the artwork is CONTAINED and centred inside it. That is what
  // the references measure -- their 281x423 cover in a 322x485 frame gives
  // the 20 at the sides and 31 at the top and foot that were first read as a
  // border of two thicknesses.
  const shape = async (w, h) => {
    await page.evaluate(({ w, h }) => new Promise((res) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#19a974'; g.fillRect(0, 0, w, h);
      const img = new Image();
      img.onload = () => { window.__card.setCbqInset(img); setTimeout(res, 250); };
      img.src = c.toDataURL('image/png');
    }), { w, h });
    await page.waitForTimeout(150);
    return layout();
  };
  // The artwork's own rect inside the frame, read off the canvas.
  const artPads = (r) => page.evaluate(({ r }) => {
    const c = document.getElementById('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = null, x1 = null, y0 = null, y1 = null;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const i = (y * c.width + x) * 4;
      if (Math.abs(d[i] - 25) < 10 && Math.abs(d[i + 1] - 169) < 10) {
        if (x0 === null || x < x0) x0 = x; if (x1 === null || x > x1) x1 = x;
        if (y0 === null || y < y0) y0 = y; if (y1 === null || y > y1) y1 = y;
      }
    }
    return { L: x0 - r.x, R: r.x + r.w - 1 - x1, T: y0 - r.y, B: r.y + r.h - 1 - y1,
             w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }, { r });
  for (const [w, h, name] of [[600, 900, 'a 2:3 cover'], [800, 800, 'a square'],
                              [1200, 800, 'a landscape still']]) {
    const l = await shape(w, h);
    const r = l.inset;
    ok(r.x === REF.inset.x && r.y === REF.inset.top
       && r.w === REF.inset.w && r.h === REF.inset.h,
       `${name}: the frame is the reference's own rect -> ${r.x},${r.y} ${r.w}x${r.h}`);
    const a = await artPads(r);
    ok(Math.abs(a.w / a.h - w / h) < 0.02,
       `${name}: the artwork is whole, at its own aspect -> ${(a.w / a.h).toFixed(3)} against ${(w / h).toFixed(3)}`);
    ok(Math.abs(a.L - a.R) <= 1 && Math.abs(a.T - a.B) <= 1 && a.L >= REF.inset.border - 1,
       `${name}: centred, with at least a ${REF.inset.border}px border -> ${a.L}/${a.R}/${a.T}/${a.B}`);
  }
  // The 2:3 cover is the reference's own shape, so its pads are the
  // reference's own numbers.
  const cover = await shape(600, 900);
  const coverPads = await artPads(cover.inset);
  ok(coverPads.L === 20 && coverPads.R === 20 && coverPads.T === 31 && coverPads.B === 31,
     `a 2:3 cover reproduces the references' 20/20/31/31 -> `
     + `${coverPads.L}/${coverPads.R}/${coverPads.T}/${coverPads.B}`);
  const edges = await Promise.all([
    px(cover.inset.x + 4, cover.inset.y + cover.inset.h / 2),
    px(cover.inset.x + cover.inset.w - 4, cover.inset.y + cover.inset.h / 2),
    px(cover.inset.x + cover.inset.w / 2, cover.inset.y + 4),
    px(cover.inset.x + cover.inset.w / 2, cover.inset.y + cover.inset.h - 4)]);
  ok(edges.every((c) => near(c, [66, 76, 167], 4)),
     'and the border is the ground colour on all four sides');

  // THE FRAME MOVES, and its rails are a rectangle read fresh on every
  // render: inside the Instagram grid's crop, off the card's edges, and
  // above whatever the quote's own stack puts under it.
  const area = await page.evaluate(() => window.__card.cbqInsetArea());
  ok(area.x1 === REF.inset.x && area.x0 > 37,
     `it starts at the right-hand limit of its own area -> ${JSON.stringify(area)}`);
  await page.evaluate(() => window.__card.setCbqInsetPos(-500, 2000));
  await page.waitForTimeout(250);
  const far = (await layout()).inset;
  ok(far.x === area.x0 && far.y === area.y1,
     `a drag past every rail is clamped to the corner of the area -> ${far.x},${far.y}`);
  ok(far.x >= 37.5 && far.x + far.w <= 1162.5,
     'which is inside the Instagram profile grid, border included');
  const sits = await layout();
  ok(sits.inset.y + sits.inset.h <= sits.eye.y,
     `and clear of the eyebrow -> frame foot ${sits.inset.y + sits.inset.h}, eyebrow top ${sits.eye.y}`);
  // A POSITION THAT IS STILL LEGAL IS NEVER MOVED.
  await page.evaluate(() => window.__card.setCbqInsetPos(300, 120));
  await page.waitForTimeout(200);
  const stays = (await layout()).inset;
  ok(stays.x === 300 && stays.y === 120,
     `a legal position is left exactly where it was put -> ${stays.x},${stays.y}`);

  // THE COPY WINS. A quote that has grown until there is nowhere left HOLDS
  // the picture -- never clipped, never drawn over the eyebrow, never
  // shrunk -- and it is put back by itself the moment there is room.
  await page.evaluate(() => window.__card.setCbqInsetPos(832, 66));
  await page.waitForTimeout(150);
  // LOADED rather than typed: an edit that overruns the box is refused, so
  // typing cannot reach this state -- the quote has to arrive long.
  await page.evaluate((h) => {
    const st = window.__card.getState();
    st.text.cbqQuote = h;
    window.__card.setState(st);
  }, '\u201c' + 'The answer ran on and on for a very long time indeed. '.repeat(7) + '\u201d');
  await page.waitForTimeout(320);
  const held = await layout();
  ok(held.held && !held.inset, 'a quote with no room left holds the image');
  ok(/No room for the image\.?/.test(await note()) || held.over,
     `and the card says so -> ${JSON.stringify(await note())}`);
  await setQuote(PLAIN);
  const back = await layout();
  ok(!back.held && back.inset.w === REF.inset.w && back.inset.h === REF.inset.h,
     `shortening puts it back at its one approved size -> ${back.inset.w}x${back.inset.h}`);
  ok((await note()) === '', 'and clears the message');

  // AND THERE IS NO SIZE CONTROL, which is what makes the three treatments
  // identical by construction rather than by a check.
  ok(await page.$('#cbqInsetWidth') === null,
     'the frame has no width slider to make it a different size');

  // THE OVERLAY'S OWN CHROME MUST NOT PAINT. This is read as a COMPUTED FILL
  // rather than as a canvas pixel, and that difference is the whole reason it
  // is here: the hit node is SVG ABOVE the canvas, so it is invisible to
  // `getImageData` and absent from the export, and every other assertion in
  // this file is a canvas read. It shipped as a bare `<rect class="image-hit">`
  // where the stylesheet writes `.image-hit .image-hit-rect` -- a DESCENDANT --
  // so it matched no rule at all, took SVG's default fill of BLACK, and
  // painted a solid black rectangle over the photograph on screen while every
  // test passed and every export was correct.
  const chrome = await page.evaluate(() => {
    const g = document.querySelector('#bubbleLayer .image-hit');
    const r = g && g.querySelector('.image-hit-rect');
    if (!r) return null;
    const cs = getComputedStyle(r);
    return { tag: g.tagName, fill: cs.fill, stroke: cs.stroke,
             events: cs.pointerEvents };
  });
  ok(chrome && /rgba\(0, 0, 0, 0\)|transparent|none/.test(chrome.fill),
     `the frame's hit node paints nothing over the picture -> ${chrome && chrome.fill}`);
  ok(chrome && chrome.events === 'all',
     'and still takes the pointer, which is its only job');
  // THE SAME FAULT FROM THE OTHER END: with no rule matching, the selection
  // ring never appeared either. Selecting the frame must show it and
  // deselecting must take it away.
  const rings = await page.evaluate(async () => {
    const read = () => {
      const r = document.querySelector('#bubbleLayer .image-hit .image-hit-rect');
      return r ? getComputedStyle(r).stroke : null;
    };
    const i = document.getElementById('canvas').getBoundingClientRect();
    const ev = (t, x, y) => document.querySelector('#bubbleLayer .image-hit')
      .dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
    const cx = i.left + i.width * 0.82, cy = i.top + i.height * 0.2;
    ev('pointerdown', cx, cy); ev('pointerup', cx, cy);
    await new Promise((r) => setTimeout(r, 180));
    const on = read();
    document.getElementById('stage').dispatchEvent(
      new PointerEvent('pointerdown', { clientX: i.left + 8, clientY: i.top + i.height - 8,
                                        bubbles: true, pointerId: 2 }));
    await new Promise((r) => setTimeout(r, 180));
    return { on, off: read() };
  });
  ok(rings.on !== 'none' && rings.on !== rings.off,
     `and the selection ring shows when the frame is picked up -> ${rings.on} / ${rings.off}`);

  // THE CONTROL IS CALLED THE INSET IMAGE, by request: it said "Image",
  // which named none of the card's pictures in particular and sat under a
  // Photo control that fills the whole top of the card. It takes the
  // BUILDER'S OWN WORDING for the analogous control rather than a fourth
  // name -- asserted against that element here, so the two cannot drift
  // apart without this failing.
  const names = await page.evaluate(() => ({
    label: document.getElementById('cbqInsetLabel').textContent.trim(),
    pick: document.getElementById('cbqInsetPick').textContent.trim(),
    builder: document.getElementById('imageLabel').textContent.trim(),
  }));
  ok(names.label === 'Inset image' && names.label === names.builder,
     `the control is named as the Builder names its own -> ${names.label} / ${names.builder}`);
  ok(/Add image|Replace/.test(names.pick),
     `and its button says what it does -> ${names.pick}`);

  /* ---------------- EDITING CHROME AND THE EXPORT ---------------- */

  // The empty well is a wash and a dashed edge so it reads as a place a
  // photograph goes. It must never reach the file -- the Title card's own
  // guard, and the same sample on screen and in the decoded JPG is what
  // says it holds.
  await page.evaluate(() => window.__card.setCbqInset(null));
  await page.waitForTimeout(260);
  const onScreen = await px(600, 20);
  const inFile = await page.evaluate(() => new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1200; c.height = 1500;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(600, 20, 1, 1).data;
      res([d[0], d[1], d[2]]);
    };
    img.src = window.__card.exportURL();
  }));
  ok(!near(onScreen, [66, 76, 167], 4),
     `the empty well is washed on screen -> rgb(${onScreen})`);
  ok(near(inFile, [66, 76, 167], 4),
     `and the file is the ground, with no chrome in it -> rgb(${inFile})`);

  // THE CARET IS THE BLOCK'S OWN INK, not the card's -- the meme caption's
  // recorded bug, which this card had already repeated once. The quote is
  // charcoal on a white box under every preset, so it keeps `.on-light`.
  const carets = await page.evaluate(() => ({
    quote: getComputedStyle(document.getElementById('edCbqQuote')).caretColor,
    onLight: document.getElementById('edCbqQuote').classList.contains('on-light'),
    eyebrow: getComputedStyle(document.getElementById('edCbqEyebrow')).caretColor,
  }));
  ok(carets.quote === 'rgb(54, 59, 67)' && carets.onLight,
     `the quote's caret is its own charcoal -> ${carets.quote}`);
  ok(carets.eyebrow === 'rgb(255, 255, 255)',
     `and the eyebrow's is the white it is drawn in -> ${carets.eyebrow}`);

  // AN EMPTY BLOCK RESERVES ITS PLACEHOLDER'S LINES. Without it
  // placeEditable() falls back to the foot of the card, where nothing can be
  // typed back in -- the fault the Title card's eyebrow was found with.
  await setQuote('');
  const empty = await page.evaluate(() => {
    const r = document.getElementById('edCbqQuote').getBoundingClientRect();
    const s = document.getElementById('stage').getBoundingClientRect();
    return Math.round((r.top - s.top) / (s.width / 1200));
  });
  ok(empty > 800 && empty < 1300,
     `an empty quote keeps its editable on the box -> y${empty}`);

  /* ---------------- CONTRAST ---------------- */

  // IT USED TO JUDGE THE CARD'S OWN COLOUR -- White on every Commercial
  // Break card -- for every block, so a quote drawn in charcoal on a white
  // box measured 1.2:1 and opened the tool with a warning about type that is
  // in fact 11:1. Each block is judged against the fill the canvas actually
  // paints under it now.
  await setQuote(PLAIN);
  await page.evaluate(() => window.__card.setCbqInset(null));
  await page.waitForTimeout(250);
  const rows = await page.evaluate(() => window.__card.inkRows());
  const row = (l) => rows.find((r) => r.label === l);
  ok(rows.length === 2 && row('The quote') && row('The eyebrow'),
     `two blocks, two colours -> ${JSON.stringify(rows.map((r) => [r.label, r.hex]))}`);
  ok(row('The quote').hex.toLowerCase() === '#363b43' && row('The quote').ratio > 10,
     `the quote is judged charcoal on its white box -> ${row('The quote').ratio.toFixed(2)}:1`);
  ok(row('The eyebrow').hex.toLowerCase() === '#ffffff'
     && Math.abs(row('The eyebrow').ratio - 2.72) < 0.15,
     `and the eyebrow white on its coral rectangle -> ${row('The eyebrow').ratio.toFixed(2)}:1`);
  // A HIGHLIGHT IS PART OF THE BACKDROP, because it is painted before the
  // type: the quote's reading moves when one is put behind it.
  await setQuote(PLAIN.replace('whichever words', '<mark>whichever words</mark>'));
  const lit = await page.evaluate(() => window.__card.inkRows());
  ok(lit.find((r) => r.label === 'The quote').ratio < row('The quote').ratio,
     `the yellow is measured too -> ${lit.find((r) => r.label === 'The quote').ratio.toFixed(2)}:1`);
  await setQuote(PLAIN);
  // AND THE NOTE SAYS NOTHING, on either card type and in all three
  // treatments: every colour here is the preset's, so a warning would be
  // about the approved design rather than about anything the writer chose.
  const notes = [];
  for (const style of ['cbquote', 'commercial']) {
    await page.selectOption('#cardTypeSelect', style);
    await page.waitForTimeout(350);
    for (const c of ['blue', 'yellow', 'coral']) {
      await reveal(page, `#cbColourRow button[data-v="${c}"]`); await page.click(`#cbColourRow button[data-v="${c}"]`);
      await page.waitForTimeout(220);
      notes.push(await page.$eval('#inkNote', (e) => e.textContent));
    }
    await reveal(page, '#cbColourRow button[data-v="blue"]'); await page.click('#cbColourRow button[data-v="blue"]');
  }
  ok(notes.every((n) => n === ''),
     `the contrast note is silent on a palette the writer cannot change -> ${JSON.stringify(notes)}`);
  await page.selectOption('#cardTypeSelect', 'cbquote');
  await page.waitForTimeout(350);

  /* ---------------- FRANCHISE AND CARD TYPE ---------------- */

  const fran = await page.evaluate(() => ({
    franchiseSelect: !!document.getElementById('franchiseSelect'),
    grouped: (window.__brand.franchises || []).map((f) => f.key),
    types: [...document.querySelectorAll('#cardTypeSelect option')].map((o) => [o.value, o.textContent]),
    on: document.getElementById('cardTypeSelect').value,
    tiles: document.querySelectorAll('#styleBar .style-btn').length,
    column: !!document.querySelector('.rail-col'),
  }));
  // THE FRANCHISE SELECT IS NOT BUILT WHILE THERE IS ONE FRANCHISE, by
  // request: a control with one answer can only make the card wrong. The
  // GROUPING is untouched and still does its work -- `franchiseOf()` is what
  // decides which card types the type select lists -- which is why the record
  // is checked here beside the missing control. `tests/franchises.js` drives
  // the two-franchise case.
  ok(!fran.franchiseSelect && fran.grouped.join() === 'our-1-question',
     `one franchise, so no control for it -> ${fran.grouped.join(', ')}`);
  ok(fran.types.map((t) => t[1]).join() === 'Title,Quote,Discussion',
     `with its own card types under it -> ${fran.types.map((t) => t[1]).join(', ')}`);
  ok(fran.on === 'cbquote', 'which reflects the card you are on');
  ok(fran.tiles === 0 && !fran.column,
     'and the left column of tiles is gone from this workspace');

  // CHANGING THE TYPE STARTS A CARD and never converts the selected one, so
  // nothing a writer has done can be lost by reaching for the dropdown.
  await page.evaluate(() => {
    const el = document.getElementById('edCbqQuote');
    el.textContent = '\u201cA committed card.\u201d';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // The commit runs on the debounced render hook, so the count is taken once
  // the rail has actually grown rather than after a guess at how long that
  // takes -- which is what makes this about the dropdown and not about
  // timing.
  const was = await page.evaluate(() => document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length);
  await page.waitForFunction(
    (n) => document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length > n, was,
    { timeout: 8000 }).catch(() => {});
  const before2 = await page.evaluate(() => document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length);
  ok(before2 === was + 1, `typing commits the card you are on -> ${was} then ${before2}`);
  await page.selectOption('#cardTypeSelect', 'commercial');
  await page.waitForTimeout(700);
  const after2 = await page.evaluate(() => ({
    style: window.__card.cardStyle(),
    thumbs: document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length,
    temps: document.querySelectorAll('#cardRail .card-slot.is-temp').length,
    kept: document.getElementById('edCbqQuote').textContent,
  }));
  ok(after2.style === 'commercial' && after2.thumbs === before2 && after2.temps === 1,
     `it begins a PROVISIONAL card beside the one you were on -> ${after2.thumbs} committed `
     + `(was ${before2}) and ${after2.temps} not yet in the carousel`);
  // And selecting the committed card back puts both selects on what it is.
  await page.evaluate(() => {
    const t = document.querySelector('#cardRail .card-slot:not(.is-temp) .card-thumb');
    if (t) t.click();
  });
  await page.waitForTimeout(500);
  ok(await page.$eval('#cardTypeSelect', (e) => e.value) === 'cbquote',
     'and selecting a thumbnail puts the dropdowns on that card');

  /* ---------------- THE PANEL ---------------- */

  const groups = await page.$$eval('.card-tools .control-group',
    (gs) => gs.filter((g) => !g.hidden && !g.closest('.tool-panel').hidden)
      .map((g) => [...g.classList].find((c) => c.startsWith('ctl-'))));
  ok(groups.join() === 'ctl-emphasis,ctl-cb-colour,ctl-cb-photo,ctl-cbq-show,ctl-cbq-inset',
     `a quote card shows only the controls that belong to it -> ${groups.join(', ')}`);
  // Colour and the photograph are in the SHARED panel, because the Title
  // card binds the same ids: a second Colour row or file input would be a
  // second binding to keep in step.
  ok(await page.$eval('#cbColourRow', (e) => e.closest('.tool-panel').id === 'panelShared'),
     'Colour is shared with the Title card rather than built twice');

  ok(errs.length === 0, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);
  console.log(fails ? `\nFAILURES: ${fails}` : '\nAll good.');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
