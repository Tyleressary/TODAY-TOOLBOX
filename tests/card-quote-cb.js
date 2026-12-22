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
  eye: { x: 71, w: 494, h: 68 },
  inset: { right: 1154, top: 66, w: 322, border: 20 },
  ground: 976,
  logoX: 98,
  size: 76,
  // The default template copy sets in five lines at the top of the ladder.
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
  // Through the RAIL rather than through the engine, because the panels are
  // the carousel's business: `setCardStyle()` alone changes the card and
  // leaves the Title card's controls on screen.
  await page.click('#styleBar button[data-style="cbquote"]');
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

  /* ---------------- THE MASTER LAYOUT ---------------- */

  const L0 = await layout();
  ok(L0.box.x === REF.box.x && L0.box.w === REF.box.w
     && L0.box.y + L0.box.h === REF.box.y1,
     `the quote box is the reference's -> x${L0.box.x} w${L0.box.w} foot ${L0.box.y + L0.box.h}`);
  ok(L0.eye.x === REF.eye.x && L0.eye.w === REF.eye.w && L0.eye.h === REF.eye.h,
     `and the eyebrow box is -> x${L0.eye.x} ${L0.eye.w}x${L0.eye.h}`);
  // THE EYEBROW IS HUNG OFF THE BOX and not placed: its foot sits inside the
  // white box, so the two travel together however tall the box becomes. One
  // number rather than a second anchor to keep in step.
  ok(L0.eye.y + L0.eye.h > L0.box.y && L0.eye.y + L0.eye.h < L0.box.y + 10,
     `the eyebrow's foot overlaps the box top -> ${L0.eye.y + L0.eye.h} against ${L0.box.y}`);
  ok(L0.well.y === 0 && L0.well.w === 1200 && L0.well.h === REF.ground,
     `the photograph's well is the top of the card -> ${JSON.stringify(L0.well)}`);
  ok(L0.size === REF.size && L0.blocks[1].n === REF.lines,
     `the template copy sets at the top of the ladder -> ${L0.size}px, ${L0.blocks[1].n} lines`);

  // Read off the CANVAS: five charcoal lines in the box, all on one left edge,
  // which is what the ink alignment is for -- the pen would put each line
  // wherever its own first glyph carries its side bearing.
  const ink = (await bands(CHARCOAL)).filter((r) => r.y0 > L0.box.y && r.y1 < REF.box.y1);
  ok(ink.length === REF.lines, `and the canvas draws ${ink.length} of them`);
  const lefts = ink.map((r) => r.x0);
  ok(Math.max(...lefts) - Math.min(...lefts) <= 2,
     `every line inks on one left edge -> ${JSON.stringify(lefts)}`);
  ok(Math.max(...ink.map((r) => r.x1)) <= REF.box.x + REF.box.w,
     'and no line reaches past the box');

  /* ---------------- THE THREE TREATMENTS ---------------- */

  // THE PRESET IS FIVE COLOURS AND A LOCKUP, NEVER A LAYOUT. The references
  // are identical to the pixel across the three, so this is the brief's own
  // test: changing treatment must change no coordinate at all.
  const geom = (l) => JSON.stringify([l.box, l.eye, l.well, l.size]);
  const shots = {};
  for (const c of ['blue', 'yellow', 'coral']) {
    await page.click(`#cbColourRow button[data-v="${c}"]`);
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
  await page.click('#cbColourRow button[data-v="blue"]');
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
  const PLAIN = '\u201cYour quote goes here. Highlight important words to emphasize '
    + 'the most meaningful part of the answer.\u201d';
  await setQuote(PLAIN);
  const plainInk = (await bands(CHARCOAL)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1)
    .map((r) => [r.x0, r.x1]);
  await setQuote(PLAIN.replace('important', '<mark>important</mark>'));
  const markInk = (await bands(CHARCOAL)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1)
    .map((r) => [r.x0, r.x1]);
  ok(JSON.stringify(plainInk) === JSON.stringify(markInk),
     `a highlight moves no glyph -> ${JSON.stringify(markInk)}`);
  const one = await bands(YELLOW);
  const inBox = one.filter((r) => r.y0 > 860 && r.y1 < REF.box.y1);
  ok(inBox.length === 1 && Math.abs((inBox[0].y1 - inBox[0].y0 + 1) - REF.markH) <= 1,
     `one band, the reference's own height -> ${JSON.stringify(inBox)}`);

  // TWO PHRASES are two bands; a phrase that WRAPS is one band per line,
  // which is what makes a highlight follow the words rather than the block.
  await setQuote(PLAIN.replace('Your quote', '<mark>Your quote</mark>')
    .replace('emphasize', '<mark>emphasize</mark>'));
  const two = (await bands(YELLOW)).filter((r) => r.y0 > 860 && r.y1 < REF.box.y1);
  ok(two.length === 2, `two phrases draw two bands -> ${two.length}`);
  await setQuote(PLAIN.replace('Highlight important words to emphasize',
                               '<mark>Highlight important words to emphasize</mark>'));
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

  /* ---------------- THE BORDERED IMAGE ---------------- */

  await setQuote(PLAIN);
  ok((await layout()).inset === null, 'with no image there is no frame at all');

  // Three shapes, each shown WHOLE: the frame is built from the picture's own
  // aspect, so a book's title is never cropped -- the brief's own point.
  const shape = async (w, h) => {
    await page.evaluate(({ w, h }) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#19a974'; g.fillRect(0, 0, w, h);
      const img = new Image();
      img.onload = () => { window.__card.setCbqInset(img); };
      img.src = c.toDataURL('image/png');
    }, { w, h });
    await page.waitForTimeout(400);
    return layout();
  };
  for (const [w, h, name] of [[600, 900, 'a tall cover'], [800, 800, 'a square'],
                              [1200, 800, 'a landscape still']]) {
    const l = await shape(w, h);
    const r = l.inset;
    const inner = { w: r.w - REF.inset.border * 2, h: r.h - REF.inset.border * 2 };
    ok(r.x + r.w === REF.inset.right && r.y === REF.inset.top,
       `${name}: the frame is anchored where the references put it -> x${r.x} y${r.y} ${r.w}x${r.h}`);
    ok(Math.abs(inner.w / inner.h - w / h) < 0.01,
       `${name}: and holds the picture at its own aspect -> ${(inner.w / inner.h).toFixed(3)} against ${(w / h).toFixed(3)}`);
    // The border is uniform, which was the decision taken over the
    // references' own 20/20/31/32 -- it has to behave for a square and a
    // landscape picture too, and a top-weighted border does not.
    const edge = await Promise.all([px(r.x + 4, r.y + r.h / 2), px(r.x + r.w - 4, r.y + r.h / 2),
                                    px(r.x + r.w / 2, r.y + 4), px(r.x + r.w / 2, r.y + r.h - 4)]);
    ok(edge.every((c) => near(c, [66, 76, 167], 4)),
       `${name}: a ${REF.inset.border}px border in the ground's colour on all four sides`);
    const mid = await px(r.x + r.w / 2, r.y + r.h / 2);
    ok(near(mid, [25, 169, 116], 6), `${name}: with the picture inside it -> rgb(${mid})`);
  }

  // THE COPY WINS. A quote that has grown up to the frame HOLDS it -- never
  // clipped, never drawn over the eyebrow, never shrunk behind the writer's
  // back -- and it is put down again by itself the moment there is room.
  // Back to the tall cover: the landscape still is only 228 tall, so no
  // quote this card will set could ever reach it.
  const held0 = await shape(600, 900);
  // LOADED rather than typed: an edit that overruns the box is refused, so
  // typing cannot reach this state -- the quote has to arrive long.
  await page.evaluate((h) => {
    const st = window.__card.getState();
    st.text.cbqQuote = h;
    window.__card.setState(st);
  }, '\u201c' + 'The answer ran on and on for a very long time indeed. '.repeat(6) + '\u201d');
  await page.waitForTimeout(320);
  const held = await layout();
  ok(held.held && held.inset, 'a quote grown into the frame holds the image');
  ok(/No room for the image\.?/.test(await note()),
     `and says so -> ${JSON.stringify(await note())}`);
  // The quote's own fault comes FIRST where there is one: the image is held
  // as a consequence of the copy, so a quote that is itself over the ceiling
  // reports that rather than the picture.
  ok(!held.over, 'and the quote itself still fits, which is what makes this the image\'s fault');
  // Nothing of it drawn: neither the picture nor its border. The well under
  // it is empty here, so what shows through is the well's own editing wash
  // rather than the bare ground -- the test is that the green has gone.
  const gone = await px(held.inset.x + held.inset.w / 2, held.inset.y + 30);
  ok(!near(gone, [25, 169, 116], 30), `with nothing of it drawn -> rgb(${gone})`);
  await setQuote(PLAIN);
  const back = await layout();
  ok(!back.held && back.inset.w === held0.inset.w,
     `shortening puts it back at the size it had -> ${back.inset.w}`);
  ok((await note()) === '', 'and clears the message');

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
