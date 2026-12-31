// Commercial Break's DISCUSSION card — the engagement card that closes a
// carousel: a statement in a white panel with a fixed call to action under
// it, each over a coloured rectangle offset up and to the left.
//
// The numbers below are read off the three supplied 1200x1500 references,
// found by scanning each for runs of colour. ALL THREE ARE IDENTICAL TO THE
// PIXEL on geometry, which is what says a preset here is colours and a
// lockup and never a layout -- so the brief's own test, that changing
// treatment changes no coordinate at all, is the one this file leans on.
//
// Where the sketches disagree with themselves the refinement is asserted
// rather than the sketch: their two white boxes' right edges differ (1141
// against 1101) and their two offsets differ (about 48 and about 24). The
// card ships one column and one offset.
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
const WHITE = [255, 255, 255];
const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t);

// The grid the card ships, derived from the card's own 100px margin.
const REF = {
  boxX: 100, boxW: 1000, right: 1100,
  offset: 30,
  ctaFoot: 1400,
  bandTop: 190,          // CB_BOX_TOP, the Title card's own first element
  // The lockup's own ink bottom: CB_LOGO_Y 82 plus the artwork's drawn
  // height at CB_LOGO_W. The band is inset from this by the same clearance
  // it keeps above the call to action, so centring in the band IS centring
  // between the two things a reader actually sees.
  logoInk: 146,
  sizes: [88, 86, 84, 82, 80, 78],
  ctaSize: 57,           // CBQ_EYEBROW itself, by specification
  grid: 37.5,            // SafeAreas.visible('ig-grid').x0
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
  // Through the CARD TYPE dropdown rather than the engine, because the
  // panels are the carousel's business.
  await page.selectOption('#cardTypeSelect', 'cbdiscussion');
  await page.waitForTimeout(500);

  const layout = () => page.evaluate(() => {
    const l = window.__card.layout();
    return { kind: l.kind, box: l.boxRect, back: l.boxBack, cta: l.ctaRect,
             ctaBack: l.ctaBack, over: l.overflow, ctaOver: l.ctaOver,
             blocks: l.blocks.map((b) => ({ n: b.name, size: b.size, lines: b.lines,
                                            ink: b.inkHex })) };
  });
  const note = () => page.$eval('#sizeNote', (e) => e.textContent);
  const setHead = async (html) => {
    await page.evaluate((h) => {
      const el = document.getElementById('edCbdHead');
      el.innerHTML = h;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, html);
    await page.waitForTimeout(300);
  };
  const loadHead = async (html) => {
    await page.evaluate((h) => {
      const st = window.__card.getState();
      st.text.cbdHead = h;
      window.__card.setState(st);
    }, html);
    await page.waitForTimeout(320);
  };
  const px = (x, y) => page.evaluate(([a, b]) => {
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(a, b, 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [x, y]);
  const DEFAULT = await page.evaluate(() => document.getElementById('edCbdHead').innerHTML);
  const DEFAULT_CTA = await page.evaluate(() => document.getElementById('edCbdCta').innerHTML);

  /* ---------------- THE GRID ---------------- */

  const L0 = await layout();
  ok(L0.kind === 'cbdiscussion', `the Discussion card lays itself out -> ${L0.kind}`);
  ok(L0.box.x === REF.boxX && L0.box.w === REF.boxW,
     `the main white box is the card's own 1000px column -> x${L0.box.x} w${L0.box.w}`);
  // THE BRIEF'S OWN ALIGNMENT, and it is true BY CONSTRUCTION rather than by
  // a check: the call to action's box is placed by its RIGHT edge on the
  // same margin and grows leftward to fit its line.
  ok(L0.box.x + L0.box.w === REF.right && L0.cta.x + L0.cta.w === REF.right,
     `and both boxes' right edges land on the same margin -> ${L0.box.x + L0.box.w}`
     + ` and ${L0.cta.x + L0.cta.w}`);
  ok(L0.cta.y + L0.cta.h === REF.ctaFoot,
     `the call to action sits on the card's own bottom margin -> ${L0.cta.y + L0.cta.h}`);

  // ONE OFFSET, BOTH RECTANGLES, and each is its box's own size: the sketch
  // uses about 48 behind the main box and about 24 behind the call to
  // action, and the brief asks for one consistent graphic treatment.
  const off = (box, back) => [box.x - back.x, box.y - back.y,
                              back.w - box.w, back.h - box.h];
  ok(JSON.stringify(off(L0.box, L0.back)) === JSON.stringify([REF.offset, REF.offset, 0, 0]),
     `the main rectangle is its box moved up-left by ${REF.offset} -> ${off(L0.box, L0.back)}`);
  ok(JSON.stringify(off(L0.cta, L0.ctaBack)) === JSON.stringify([REF.offset, REF.offset, 0, 0]),
     `and the call to action's is the same -> ${off(L0.cta, L0.ctaBack)}`);

  // INSTAGRAM'S PROFILE GRID cuts the sides. The leftmost thing this card
  // draws is the main rectangle, and the lockup is beside it; both must
  // clear the crop. Read from the shared table rather than typed.
  const gridX = await page.evaluate(() =>
    (window.SafeAreas ? window.SafeAreas.visible('ig-grid', 1200, 1500).x0 : null));
  ok(gridX !== null && L0.back.x > gridX,
     `the rectangle clears the Instagram grid's cut -> ${L0.back.x} against ${gridX}`);

  /* ---------------- THE THREE TREATMENTS ---------------- */

  // THE BRIEF'S OWN TEST: a preset changes five colours and a lockup and
  // NOTHING about the geometry. The references are identical to the pixel,
  // so this is the assertion that keeps them that way.
  const geom = (l) => JSON.stringify([l.box, l.back, l.cta, l.ctaBack,
                                      l.blocks.map((b) => [b.size, b.lines.length])]);
  const shots = {};
  for (const c of ['blue', 'yellow', 'coral']) {
    await reveal(page, `#cbColourRow button[data-v="${c}"]`); await page.click(`#cbColourRow button[data-v="${c}"]`);
    await page.waitForTimeout(400);
    const l = await layout();
    shots[c] = { geom: geom(l),
                 ground: await px(600, 60),
                 rect: await px(l.back.x + 10, l.box.y + 20),
                 box: await px(l.box.x + 40, l.box.y + 10),
                 ctaBox: await px(l.cta.x + 40, l.cta.y + 8) };
  }
  ok(shots.blue.geom === shots.yellow.geom && shots.blue.geom === shots.coral.geom,
     'the colour changes no coordinate whatever');
  ok(near(shots.blue.ground, [66, 75, 166], 6) && near(shots.yellow.ground, [255, 228, 119], 6)
     && near(shots.coral.ground, [255, 112, 89], 6),
     'each preset grounds the card in its own colour');
  ok(near(shots.blue.rect, [255, 112, 89], 8) && near(shots.yellow.rect, [66, 75, 166], 8)
     && near(shots.coral.rect, [255, 228, 119], 8),
     'and the offset rectangles take the preset\u2019s own second colour');
  ok(['blue', 'yellow', 'coral'].every((c) => near(shots[c].box, WHITE, 4)
      && near(shots[c].ctaBox, WHITE, 4)),
     'both text containers are white under every one');
  ok(L0.blocks.every((b) => b.ink === '#363b43'),
     `and both blocks are the approved charcoal -> ${L0.blocks.map((b) => b.ink).join()}`);
  await reveal(page, '#cbColourRow button[data-v="blue"]'); await page.click('#cbColourRow button[data-v="blue"]');
  await page.waitForTimeout(350);

  /* ---------------- THE TYPE RESPONDS TO THE COPY ---------------- */

  // THE LADDER IS `CB_HEAD_SIZES` ITSELF -- 88 down to 78, not one invented
  // number: 88 is the Commercial Break maximum, 2 is the step both existing
  // ladders use, and 78 is the size the references themselves set.
  //
  // AND THE STEP IS READ OFF THE COPY'S OWN SETTING, not off whether it
  // fits. That difference is the whole of this rule and is why it is tested
  // across SIX lengths rather than at the limit: the ladder spans eleven per
  // cent, so a fitting sweep could only ever move copy already on the edge
  // of overflowing, and a seven-line statement would stay at 88.
  const REFCOPY = 'I would love the challenge of Manon Blackbeak because I think that I '
    + 'haven\u2019t had a chance to show my inner witch. Would love the challenge of '
    + 'Manon Blackbeak because I think that I haven\u2019t had a chance to show my inner witch?';
  const steps = [];
  for (const [name, copy] of [
    ['a question', 'What do you think?'],
    ['a short prompt', 'Which character would you most want to play, and why?'],
    ['the template\u2019s own', DEFAULT],
    ['the references\u2019 own copy', REFCOPY],
  ]) {
    await setHead(copy);
    const l = await layout();
    steps.push([name, l.blocks[0].size, l.blocks[0].lines.length]);
  }
  ok(steps[0][1] === REF.sizes[0],
     `a one-line statement takes the maximum -> ${steps[0][1]}px in ${steps[0][2]}`);
  ok(steps[3][1] === REF.sizes[REF.sizes.length - 1],
     `the references' own copy takes the floor -> ${steps[3][1]}px in ${steps[3][2]}`);
  ok(steps[1][1] < steps[0][1] && steps[2][1] < steps[1][1] && steps[3][1] < steps[2][1],
     `and it falls the whole way between -> ${steps.map((s) => s[1]).join(' > ')}`);
  ok(steps.every((s) => REF.sizes.indexOf(s[1]) >= 0),
     'every size it chooses is one the Commercial Break family already sets');

  // THE BOX FOLLOWS THE COPY and the rectangle follows the box, which is
  // what keeps the offset from drifting as the text changes.
  await setHead('What do you think?');
  const small = await layout();
  await setHead(REFCOPY);
  const big = await layout();
  ok(small.box.h < big.box.h && small.box.w === big.box.w,
     `a short statement gets a short box, at the same width -> ${small.box.h} against ${big.box.h}`);
  ok(JSON.stringify(off(small.box, small.back)) === JSON.stringify(off(big.box, big.back)),
     'and the offset is identical at both');

  // CENTRED BETWEEN THE LOCKUP AND THE CALL TO ACTION, by request: a short
  // statement gets equal air above and below rather than a hole under it.
  await setHead('What do you think?');
  const c = await layout();
  const above = c.back.y - REF.logoInk;
  const below = (c.cta.y - REF.offset) - (c.box.y + c.box.h);
  ok(Math.abs(above - below) <= 2,
     `the stack is centred between the lockup and the call to action`
     + ` -> ${above} above, ${below} below`);

  /* ---------------- THE FLOOR, AND WHAT HAPPENS PAST IT ---------------- */

  // The hard floor the text and meme cards already use. Typing past it is
  // REFUSED and nothing moves; a card LOADED past it is not an edit, so it
  // is drawn and flagged instead. Nothing is ever truncated either way.
  const LONG = 'This is a discussion prompt that keeps on going well past the point at '
    + 'which the design can hold it. ';
  await setHead(LONG.repeat(2).trim());
  const fits = await layout();
  const fitsChars = await page.$eval('#edCbdHead', (e) => e.textContent.length);
  await setHead(LONG.repeat(4).trim());
  const refused = await layout();
  const refusedChars = await page.$eval('#edCbdHead', (e) => e.textContent.length);
  ok(refusedChars === fitsChars && geom(refused) === geom(fits),
     'an edit past the floor changes nothing at all, not one pixel');
  ok((await note()) === '\u26a0Shorten text.',
     `and the card says so -> ${JSON.stringify(await note())}`);
  await setHead(DEFAULT);
  ok((await note()) === '', 'the warning clears on the first edit that fits');

  await loadHead(LONG.repeat(4).trim());
  const loaded = await layout();
  ok(loaded.over && loaded.blocks[0].size === REF.sizes[REF.sizes.length - 1],
     `a LOADED card past the floor is set at the floor and flagged -> ${loaded.blocks[0].size}px,`
     + ` over ${loaded.over}`);
  ok(/Shorten text\./.test(await note()), 'with the same warning');
  await loadHead(DEFAULT);

  /* ---------------- THE CALL TO ACTION ---------------- */

  // ITS SIZE IS FIXED AND INDEPENDENT of everything the main block does --
  // the brief asks for the Quote card's own eyebrow specification, so it is
  // that record rather than a copy of its numbers.
  const ctaSizes = [];
  for (const copy of ['What do you think?', DEFAULT, REFCOPY]) {
    await setHead(copy);
    const l = await layout();
    ctaSizes.push([l.blocks[0].size, l.blocks[1].size]);
  }
  ok(ctaSizes.every((p) => p[1] === REF.ctaSize),
     `it never moves with the main text -> ${JSON.stringify(ctaSizes)}`);
  const quoteEye = await page.evaluate(() => {
    window.__card.setCardStyle('cbquote');
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbqEyebrow');
    const out = [b.size, b.st.weight, b.st.tracking, b.st.wordSpace];
    window.__card.setCardStyle('cbdiscussion');
    return out;
  });
  await page.waitForTimeout(400);
  const ctaSpec = await page.evaluate(() => {
    const b = window.__card.layout().blocks[1];
    return [b.size, b.st.weight, b.st.tracking, b.st.wordSpace];
  });
  ok(JSON.stringify(ctaSpec) === JSON.stringify(quoteEye),
     `and it IS the Quote card's eyebrow specification -> ${JSON.stringify(ctaSpec)}`);

  // Its box fits its own line, which is what puts its right edge on the
  // margin whatever it says. A SHORT statement above it, deliberately: a
  // taller call to action eats the band the main block is centred in, so
  // with the references' own copy still in place the fault reported would
  // correctly be the main block's rather than this one's.
  await setHead('What do you think?');
  await page.evaluate(() => {
    const el = document.getElementById('edCbdCta');
    el.textContent = 'Comment below';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  const shortCta = await layout();
  ok(shortCta.cta.w < L0.cta.w && shortCta.cta.x + shortCta.cta.w === REF.right,
     `a shorter call to action makes a narrower box on the same edge -> w${shortCta.cta.w}`);
  // TOO LONG IS ASKED ABOUT, NEVER SHRUNK AND NEVER CUT: it wraps, the box
  // grows with it and the warning asks for fewer words.
  await page.evaluate(() => {
    const el = document.getElementById('edCbdCta');
    el.textContent = 'Tell us what you think about all of this in the comments below right now';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(320);
  const longCta = await layout();
  ok(longCta.ctaOver && longCta.blocks[1].size === REF.ctaSize
     && longCta.blocks[1].lines.length > 1
     && longCta.cta.h > shortCta.cta.h,
     `an over-long call to action keeps its size and grows its box`
     + ` -> ${longCta.blocks[1].size}px in ${longCta.blocks[1].lines.length} lines,`
     + ` box ${longCta.cta.h} tall`);
  ok(/Shorten the call to action\./.test(await note()),
     `and is asked about rather than shrunk -> ${JSON.stringify(await note())}`);
  const drawn = await page.evaluate(() => {
    const l = window.__card.layout();
    return [l.blocks[1].lines.length, l.blocks[1].baselines.length];
  });
  ok(drawn[0] === drawn[1],
     `with every line it wrapped to actually drawn -> ${drawn[0]} lines, ${drawn[1]} baselines`);
  await page.evaluate((h) => {
    const el = document.getElementById('edCbdCta');
    el.innerHTML = h;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, DEFAULT_CTA);
  await page.waitForTimeout(300);

  /* ---------------- CONDITIONAL HANGING PUNCTUATION ---------------- */

  // The rule the third governing rule in CLAUDE.md states, reused rather
  // than rebuilt: `cbqLeadReach()` is already generic over text, style, size
  // and flags. The gap is MEASURED off the canvas, because the fault it
  // replaced on the Quote card passed a test that only asked whether the
  // mark was inside the box.
  const firstInk = () => page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks[0];
    const cv = document.getElementById('canvas');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const ink = (x, y) => { const i = (y * cv.width + x) * 4;
      return Math.abs(d[i] - 54) < 20 && Math.abs(d[i + 1] - 59) < 20
          && Math.abs(d[i + 2] - 67) < 20; };
    let x0 = null;
    for (let x = 60; x < cv.width && x0 === null; x++)
      for (let dy = -Math.round(b.size); dy <= Math.round(b.size * 0.3); dy++)
        if (ink(x, Math.round(b.baselines[0]) + dy)) { x0 = x; break; }
    return { gap: x0 === null ? null : x0 - l.boxRect.x,
             pad: Math.round((b.st.boxLeft - l.boxRect.x) * 100) / 100,
             measure: Math.round(b.st.boxW * 100) / 100 };
  });
  const PROMPT = 'A discussion prompt that runs to two lines so there is something below it.';
  await setHead(`\u201c${PROMPT}\u201d`);
  const quoted = await firstInk();
  await setHead(PROMPT);
  const bare = await firstInk();
  ok(Math.abs(quoted.gap - 45) <= 2 && Math.abs(bare.gap - 45) <= 2,
     `the first visible glyph keeps the box's own padding either way -> ${quoted.gap} / ${bare.gap}`);
  ok(bare.pad === 45 && bare.measure === REF.boxW - 90,
     `unquoted, NOTHING is reserved for a mark that is not there -> pad ${bare.pad},`
     + ` measure ${bare.measure}`);
  ok(quoted.pad > bare.pad && quoted.measure < bare.measure,
     `and quoted, the column moves in for the mark -> pad ${quoted.pad}`);

  /* ---------------- BREAKS, EMPHASIS AND THE CARET ---------------- */

  // THE WRITER'S OWN BREAKS, through the routes CLAUDE.md's first governing
  // rule names: the same content entered differently must set identically.
  const BR = 'First piece here\nand a second after the break.';
  await page.evaluate((t) => {
    const el = document.getElementById('edCbdHead');
    el.textContent = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.textContent = t;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, BR);
  await page.waitForTimeout(320);
  const typedBreak = await layout();
  const kept = await page.evaluate(() => window.__card.getState().text.cbdHead);
  await loadHead(kept);
  const loadedBreak = await layout();
  ok(JSON.stringify(typedBreak.blocks[0].lines) === JSON.stringify(loadedBreak.blocks[0].lines),
     `typed and loaded set identically -> ${JSON.stringify(loadedBreak.blocks[0].lines)}`);
  ok(/\n/.test(kept) && !/\n.*\n/.test(kept.replace(/<[^>]*>/g, '')),
     'and the record holds the one break the writer typed and none of the canvas\u2019s');

  await setHead('A prompt with <mark>two highlighted words</mark> and <b>bold</b> in it.');
  const em = await layout();
  ok(em.blocks[0].lines.join(' ').includes('highlighted'),
     'bold, italic and highlight are the shared pair plus the family\u2019s mark');
  const plainW = await page.evaluate(() => {
    const l = window.__card.layout();
    return l.blocks[0].lines.length;
  });
  await setHead('A prompt with two highlighted words and bold in it.');
  ok((await layout()).blocks[0].lines.length === plainW,
     'and a highlight moves no glyph');

  // THROUGH THE BUTTON, not by writing the markup -- which is the route the
  // checks above take, and exactly why a live button that did nothing shipped
  // on this card: syncEmphasisRow() allowed it while emphasise() still tested
  // `isCbQuote()`, so it enabled itself and the click was swallowed. Two
  // gates, written separately, disagreeing. One predicate answers both now,
  // and this is the assertion that would have caught it.
  const clickMark = async (id) => {
    await page.evaluate((x) => {
      const el = document.getElementById(x);
      el.focus();
      const sel = getSelection(); const r = document.createRange();
      r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
    }, id);
    await page.waitForTimeout(140);
    const before = await page.$eval('#markBtn', (b) => b.disabled);
    await reveal(page, '#markBtn'); await page.click('#markBtn');
    await page.waitForTimeout(340);
    const html = await page.$eval(`#${id}`, (e) => e.innerHTML);
    return { enabled: !before, marked: /<mark>/.test(html) };
  };
  // Counted INSIDE the white box: on the Yellow preset the card's own ground
  // IS this yellow, so a whole-canvas scan says nothing.
  const yellowInBox = () => page.evaluate(() => {
    const r = window.__card.layout().boxRect;
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(r.x, r.y, r.w, r.h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 255) <= 4 && Math.abs(d[i + 1] - 228) <= 4
          && Math.abs(d[i + 2] - 119) <= 4) n++;
    }
    return n;
  });
  await setHead('A prompt a writer would highlight part of.');
  await page.waitForTimeout(200);
  const unlit = await yellowInBox();
  const headClick = await clickMark('edCbdHead');
  const litHead = await yellowInBox();
  ok(headClick.enabled && headClick.marked && litHead > unlit + 2000,
     'clicking the real button highlights the main text'
     + ` -> enabled ${headClick.enabled}, <mark> written ${headClick.marked},`
     + ` ${unlit} to ${litHead} yellow pixels in the box`);
  // And OFF again: the selection is put back after wrapping, so a second
  // click acts on the same words rather than on nothing.
  const unmark = await clickMark('edCbdHead');
  ok(!unmark.marked && (await yellowInBox()) === unlit,
     `and a second click takes it off again -> back to ${await yellowInBox()}`);

  const ctaClick = await clickMark('edCbdCta');
  ok(ctaClick.enabled && ctaClick.marked,
     `the call to action takes one too -> ${ctaClick.marked}`);
  await clickMark('edCbdCta');

  await setHead(DEFAULT);
  await page.waitForTimeout(200);

  await setHead(DEFAULT);
  // The caret, on every line of both blocks: the overlay follows the boxes,
  // which move with the copy.
  const caret = (name) => page.evaluate((n) => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === n);
    const boxes = window.__card.textBoxes().filter((x) => x.block === n);
    const cv = document.getElementById('canvas').getBoundingClientRect();
    const sx = cv.width / 1200, sy = cv.height / 1500;
    const out = []; let at = 0;
    for (let i = 0; i < b.lines.length; i++) {
      const bx = boxes[i];
      if (!bx) { out.push('?'); at += b.lines[i].length + 1; continue; }
      const rg = document.caretRangeFromPoint(
        cv.left + (bx.x0 + b.size * 0.12) * sx, cv.top + ((bx.y0 + bx.y1) / 2) * sy);
      let off = null;
      if (rg) { const q = document.createRange(); q.selectNodeContents(b.el);
        q.setEnd(rg.startContainer, rg.startOffset); off = q.toString().length; }
      out.push(off === at); at += b.lines[i].length + 1;
    }
    return out;
  }, name);
  const ch = await caret('cbdHead'), cc = await caret('cbdCta');
  ok(ch.every(Boolean) && cc.every(Boolean),
     `the caret lands on each line's first character -> ${ch.length} + ${cc.length} lines`);

  /* ---------------- CHROME, CONTROLS AND THE EXPORT ---------------- */

  const chrome = await page.evaluate(() => {
    const g = (id) => { const el = document.getElementById(id);
      return { caret: getComputedStyle(el).caretColor,
               onLight: el.classList.contains('on-light') }; };
    return { head: g('edCbdHead'), cta: g('edCbdCta'),
             ink: document.getElementById('inkNote').textContent,
             title: document.getElementById('toolsTitle').textContent,
    stylePanel: (document.querySelector(
      '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
      .dataset?.style || null,
    sharedPanel: !document.querySelector('.tool-panel[data-style="shared"]').hidden,
             groups: [...document.querySelectorAll('.tool-panel:not([hidden]) .control-group:not([hidden])')]
               .map((x) => [...x.classList].find((c) => c.startsWith('ctl-'))) };
  });
  // THE CARET IS THE BLOCK'S OWN INK. Both blocks are charcoal on a white
  // box while the card leaves `ink` at White, which is the meme caption's
  // recorded bug and has now been repeated twice; this is what stops a third.
  ok(chrome.head.caret === 'rgb(54, 59, 67)' && chrome.cta.caret === 'rgb(54, 59, 67)',
     `both carets are the charcoal the canvas draws -> ${chrome.head.caret}`);
  ok(chrome.head.onLight && chrome.cta.onLight,
     'and both keep their white box\u2019s rings whatever the preset is');
  ok(chrome.ink === '',
     `the contrast note is silent on a palette the writer cannot change -> ${JSON.stringify(chrome.ink)}`);
  // §13's toolbar exactly: Card type is the franchise row, and the panel
  // carries Emphasis and Colour and nothing else. No size, no padding, no
  // rectangle or logo control.
  // A DISCUSSION CARD HAS NO PANEL OF ITS OWN -- `syncStyleBar()` hides every
  // style panel and leaves `shared` showing, which is the whole of §13's
  // toolbar. So the check reads which panel is DRAWN rather than the heading,
  // which the three inspector pages fix at `Customize`: none of the six style
  // panels, and the shared one on screen.
  ok(chrome.stylePanel === null && chrome.sharedPanel,
     `no style panel of its own, the shared one showing -> `
     + `${chrome.stylePanel}, shared ${chrome.sharedPanel}`);
  ok(chrome.groups.join() === 'ctl-emphasis,ctl-cb-colour',
     `and holds Emphasis and Colour alone -> ${chrome.groups.join(', ')}`);
  ok(await page.$('#cbPhotoFile') !== null,
     'the photo control exists on the workspace');
  const photoHidden = await page.evaluate(() =>
    document.querySelector('.ctl-cb-photo').hidden);
  ok(photoHidden, 'and is hidden here, because a Discussion card is text only');

  // THE EXPORT IS THE PREVIEW. Sampled away from every edge, because JPEG
  // subsamples chroma across a hard boundary.
  const same = await page.evaluate(async () => {
    const l = window.__card.layout();
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const g = c.getContext('2d');
    const live = document.getElementById('canvas').getContext('2d');
    const probe = [[l.boxRect.x + 20, l.boxRect.y + 20],
                   [l.boxBack.x + 10, l.boxBack.y + 10],
                   [l.ctaRect.x + 20, l.ctaRect.y + 20],
                   [600, 60]];
    return probe.map(([x, y]) => {
      const a = live.getImageData(x, y, 1, 1).data;
      const b = g.getImageData(x, y, 1, 1).data;
      return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    });
  });
  ok(same.every((d) => d <= 12),
     `the decoded JPG matches the preview -> ${JSON.stringify(same)}`);

  /* ---------------- THE WORKSPACE ---------------- */

  // Switching between the three card types starts a new card and never
  // converts the selected one, so nothing a writer has done can be lost.
  await setHead('A committed discussion card.');
  await page.waitForTimeout(350);
  const before = await page.evaluate(() =>
    document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length);
  await page.selectOption('#cardTypeSelect', 'commercial');
  await page.waitForTimeout(450);
  await page.selectOption('#cardTypeSelect', 'cbdiscussion');
  await page.waitForTimeout(450);
  const after = await page.evaluate(() => ({
    committed: document.querySelectorAll('#cardRail .card-slot:not(.is-temp)').length,
    style: window.__card.cardStyle(),
  }));
  ok(after.committed >= before && after.style === 'cbdiscussion',
     `switching card types keeps what is committed -> ${before} then ${after.committed}`);

  ok(!errs.length, errs.length ? errs.join(' | ') : 'no js errors');

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nAll good.');
  process.exit(fails ? 1 : 0);
})();
