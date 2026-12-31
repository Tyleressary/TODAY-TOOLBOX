// The Quote card: its composition, its automatic sizing, and its life
// alongside Headline cards in one carousel.
//
// The geometry asserted here is the supplied reference card's own, measured
// off that file at 1200x1500 -- quote baselines 1064 / 1129 / 1194 / 1259 (a
// pitch of exactly 65), the source at 1318, the caption at 1367 and the
// lockup at 1417. Where it can, this reads the CANVAS rather than the
// layout object: a band of white ink on the rendered pixels is the thing a
// reader actually sees.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

const REF = '“Always use Source Sans 3 Black at 65 point for longer quotes that '
          + 'need more emphasis and keep text readable across all layouts.”';
const SHORT = '“We did it.”';
const MEDIUM = '“This is the kind of quote that runs to a couple of lines on the card.”';
const LONG = '“The storm came through just after midnight and by morning the whole street '
           + 'had changed, every tree down, every porch light out, and the neighbours were '
           + 'already outside with chainsaws and coffee for anyone who needed either.”';
const ABSURD = 'The quick brown fox jumps over the lazy dog. '.repeat(14);

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  // Bands of white ink on the rendered canvas, the same scan the reference
  // card was measured with.
  await page.evaluate(() => {
    window.__bands = () => {
      const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
      const out = [];
      let cur = null;
      for (let y = 0; y < 1500; y++) {
        let n = 0, x0 = 1200, x1 = 0;
        for (let x = 0; x < 1200; x++) {
          const i = (y * 1200 + x) * 4;
          if (d[i] > 242 && d[i + 1] > 242 && d[i + 2] > 242) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
        }
        if (n >= 3) {
          if (!cur) cur = { y0: y, y1: y, x0, x1 };
          else { cur.y1 = y; cur.x0 = Math.min(cur.x0, x0); cur.x1 = Math.max(cur.x1, x1); }
        } else if (cur && y - cur.y1 > 2) { out.push(cur); cur = null; }
      }
      if (cur) out.push(cur);
      return out;
    };
    window.__setQuote = async (t) => {
      const el = document.getElementById('edQuote');
      el.textContent = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 260));
      const l = window.__card.layout();
      return {
        size: l.size, lines: l.quoteLines.length, over: !!l.overflow,
        top: Math.round(l.rawTop),
        source: l.sourceBaselines[0], caption: l.captionBaselines[0],
        sourceSize: l.blocks.find((b) => b.name === 'source').size,
        captionSize: l.blocks.find((b) => b.name === 'caption').size,
        logoTop: l.logoTop,
        note: document.getElementById('sizeNote').textContent,
      };
    };
  });

  // ---- a quote card is created, not converted
  // The workspace opens on a provisional headline card: keep it, so there is
  // a committed card for Quote to leave alone.
  const made = await page.evaluate(async () => {
    document.getElementById('keepCard').click();
    await new Promise((r) => setTimeout(r, 400));
    const before = { count: window.__carousel.count(),
                     text: document.getElementById('edHeadline').textContent };
    window.__carousel.setStyle('quote');
    await new Promise((r) => setTimeout(r, 450));
    const provisional = { count: window.__carousel.count(), temp: window.__carousel.isTemp() };
    document.getElementById('keepCard').click();
    await new Promise((r) => setTimeout(r, 450));
    return { before, provisional, after: window.__carousel.count(),
             styles: [0, 1].map((i) => window.__carousel.styleOf(i)),
             card1Head: window.__carousel.stateOf(0).text.headline,
             live: window.__card.cardStyle(),
             title: document.getElementById('toolsTitle').textContent,
             panel: (document.querySelector(
        '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
               .dataset?.style || null };
  });
  ok(made.provisional.count === made.before.count && made.provisional.temp,
     'choosing Quote starts a provisional card rather than adding one');
  ok(made.after === made.before.count + 1 && made.styles[0] === 'headline' && made.styles[1] === 'quote',
     `and keeping it adds a quote card beside the headline one -> ${JSON.stringify(made.styles)}`);
  ok(made.card1Head.replace(/\s+/g, ' ').trim() === made.before.text.replace(/\s+/g, ' ').trim(),
     'card 1 keeps its own headline, untouched');
  // WHICH PANEL IS SHOWING, read off the panel rather than off the heading:
  // the three inspector pages head the column `Customize` and say which card
  // they are on with the panel they draw, so a check on the words was
  // asserting a label where it meant a state -- the fault this repository
  // already records for `logoKey`.
  ok(made.live === 'quote' && made.panel === 'quote',
     `the toolbar switches with it -> "${made.panel}" panel, headed "${made.title}"`);

  // ---- the reference composition, off the rendered pixels
  const ref = await page.evaluate(async (t) => {
    const r = await window.__setQuote(t);
    r.bands = window.__bands().filter((b) => b.y0 > 950);
    return r;
  }, REF);
  const b = ref.bands;
  ok(ref.size === 65 && ref.lines === 4,
     `the reference copy sets itself at 65px in four lines -> ${ref.size}px, ${ref.lines} lines`);
  ok(b.length === 7, `seven bands of ink on the canvas: four quote lines, source, caption, lockup -> ${b.length}`);
  // Baselines are the reference's; the scan reads ink bottoms, which sit a
  // descender below them, so the quote lines are checked on their pitch and
  // their measured extents instead.
  const pitch = b.slice(0, 4).map((r, i, a) => (i ? r.y0 - a[i - 1].y0 : 0)).slice(1);
  ok(pitch.every((p) => near(p, 65, 2)), `the four lines are 65px apart -> ${JSON.stringify(pitch)}`);
  ok(near(b[0].y0, 1019, 2) && near(b[3].y1, 1270, 2),
     `the block sits where the reference's does (ink ${b[0].y0}..${b[3].y1} against 1020..1271)`);
  ok(near(b[0].x0, 68, 2) && near(b[0].x1, 1099, 2),
     `and spans the reference's measure with its opening mark hung `
     + `(${b[0].x0}..${b[0].x1}, the reference's own 85..1116 less half the mark)`);
  ok(near(b[4].y1, 1317, 2) && near(b[5].y1, 1372, 2) && near(b[6].y0, 1418, 1),
     `source, caption and lockup land on 1318 / 1367 / 1417 -> ${b[4].y1} / ${b[5].y1} / ${b[6].y0}`);
  ok(b.slice(1).every((r) => near((r.x0 + r.x1) / 2, 600, 2)),
     'every block below the hung line is centred on the card');

  // ---- optical margin alignment, read off the rendered canvas
  // Line 1 opens with a quotation mark. Centred, half its advance comes off
  // so the body's optical centre lands on the card's; left-aligned, all of it
  // does, so the first LETTER lands on the box edge and the mark hangs in the
  // margin. Nothing else on the card moves either way.
  const hung = await page.evaluate(async (refText) => {
    await window.__setQuote(refText);
    const cv = document.getElementById('canvas');
    const ctx = cv.getContext('2d');
    const inkSpan = (y0, y1) => {
      const d = ctx.getImageData(0, y0, 1200, y1 - y0).data;
      let lo = 1200, hi = -1;
      for (let x = 0; x < 1200; x++) {
        for (let y = 0; y < y1 - y0; y++) {
          const i = (y * 1200 + x) * 4;
          if (d[i] > 242 && d[i + 1] > 242 && d[i + 2] > 242) {
            if (x < lo) lo = x;
            if (x > hi) hi = x;
            break;
          }
        }
      }
      return [lo, hi];
    };
    const lines = () => {
      const l = window.__card.layout();
      return l.quoteBaselines.map((bl) =>
        inkSpan(Math.round(bl - l.size * 0.78), Math.round(bl + l.size * 0.25)));
    };
    // Where the overlay puts line 1, in canvas pixels: this is what the caret
    // and the selection follow, so it has to sit on the glyphs.
    const overlayLine1 = () => {
      const el = document.getElementById('edQuote');
      const t = el.firstChild;
      const end = (el.textContent.indexOf('\n') + 1) || el.textContent.length;
      const r = document.createRange();
      r.setStart(t, 0); r.setEnd(t, end - 1);
      const box = r.getBoundingClientRect();
      const stage = cv.getBoundingClientRect();
      const k = 1200 / stage.width;
      return { left: +((box.left - stage.left) * k).toFixed(1),
               right: +((box.right - stage.left) * k).toFixed(1) };
    };
    const firstLetter = () => {
      const el = document.getElementById('edQuote');
      const r = document.createRange();
      r.setStart(el.firstChild, 1); r.setEnd(el.firstChild, 2);
      const stage = cv.getBoundingClientRect();
      return +((r.getBoundingClientRect().left - stage.left) * (1200 / stage.width)).toFixed(1);
    };
    const out = { centred: lines(), overlayCentred: overlayLine1(),
                  indent: getComputedStyle(document.getElementById('edQuote')).textIndent };
    window.__card.setAlign('left');
    await new Promise((r) => setTimeout(r, 350));
    out.left = lines();
    out.firstLetterLeft = firstLetter();
    out.overlayLeft = overlayLine1();
    window.__card.setAlign('center');
    await new Promise((r) => setTimeout(r, 300));
    return out;
  }, REF);

  ok(near(hung.centred[0][0], 68, 2) && near(hung.centred[1][0], 148, 2)
     && near(hung.centred[2][0], 89, 2) && near(hung.centred[3][0], 183, 2),
     `centred: only the line with the mark moves -> ${hung.centred.map((x) => x[0]).join(', ')} `
     + 'against the reference\'s 85, 148, 89, 183');
  ok(hung.left[0][0] < 80 - 20 && near(hung.left[1][0], 83, 3),
     `left-aligned: the mark hangs past the 80px box edge to ${hung.left[0][0]}, `
     + `while the lines below start at ${hung.left[1][0]}`);
  ok(near(hung.firstLetterLeft, 80, 1),
     `and the first LETTER lands on the box edge -> ${hung.firstLetterLeft}px, which is what `
     + 'hanging the mark is for');
  ok(Math.abs(hung.overlayCentred.left - hung.centred[0][0]) <= 6
     && Math.abs(hung.overlayCentred.right - hung.centred[0][1]) <= 6,
     `the overlay follows the hang, so the caret stays on the glyphs -> overlay `
     + `${hung.overlayCentred.left}..${hung.overlayCentred.right} over ink `
     + `${hung.centred[0][0]}..${hung.centred[0][1]}`);
  ok(Math.abs(hung.overlayLeft.left - hung.left[0][0]) <= 6,
     `and does so left-aligned too -> overlay ${hung.overlayLeft.left} over ink ${hung.left[0][0]}`);

  // ---- automatic sizing
  const cases = {};
  for (const [name, text] of [['short', SHORT], ['medium', MEDIUM], ['long', LONG], ['absurd', ABSURD]]) {
    cases[name] = await page.evaluate((t) => window.__setQuote(t), text);
  }
  ok(cases.short.size === 90 && cases.medium.size === 90 && ref.size === 65 && cases.long.size === 65,
     `size falls as the copy grows: short ${cases.short.size}, medium ${cases.medium.size}, `
     + `reference ${ref.size}, long ${cases.long.size}`);
  ok(cases.short.lines === 1 && cases.medium.lines <= 3 && cases.long.lines > 4,
     `and the wrapping follows: ${cases.short.lines} / ${cases.medium.lines} / ${cases.long.lines} lines`);
  ok(!cases.long.over && cases.long.top > 100,
     `a very long quote still fits on the card at 65px (ink top ${cases.long.top})`);
  ok(cases.absurd.size === 65 && cases.absurd.over && /too long/.test(cases.absurd.note),
     '65 is a hard floor: copy that cannot fit warns instead of shrinking further');
  const fixed = [ref, cases.short, cases.medium, cases.long, cases.absurd];
  ok(fixed.every((r) => r.sourceSize === 38 && r.captionSize === 30
                     && r.source === 1318 && r.caption === 1367 && r.logoTop === 1417),
     'the source and the caption keep their own size and position at every quote size');

  // ---- a long source name
  const longSource = await page.evaluate(async () => {
    await window.__setQuote('“A short quote with a long attribution.”');
    const el = document.getElementById('edSource');
    el.textContent = 'Dr Alexandra Fitzwilliam-Harrington, Senior Research Fellow, '
                   + 'National Institute of Atmospheric Science';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 260));
    const l = window.__card.layout();
    const bands = window.__bands().filter((x) => x.y0 > 950);
    return { lines: l.sourceLines.length, size: l.blocks.find((x) => x.name === 'source').size,
             caption: l.captionBaselines[0], logoTop: l.logoTop,
             quoteLast: l.quoteBaselines[l.quoteBaselines.length - 1],
             widest: Math.max(...bands.map((x) => x.x1 - x.x0)) };
  });
  ok(longSource.lines > 1 && longSource.size === 38,
     `a long source wraps instead of shrinking -> ${longSource.lines} lines at ${longSource.size}px`);
  ok(longSource.caption === 1367 && longSource.logoTop === 1417 && longSource.quoteLast < 1259,
     'it pushes the quote up and leaves the caption and the lockup where they were');
  ok(longSource.widest <= 1040, `nothing crosses the measure -> widest ink ${longSource.widest}px of 1040`);

  // ---- no caption
  const noCap = await page.evaluate(async (refText) => {
    document.getElementById('edSource').textContent = 'First Last';
    await window.__setQuote(refText);
    const t = document.getElementById('captionToggle');
    t.checked = false; t.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 260));
    const l = window.__card.layout();
    return { bands: window.__bands().filter((x) => x.y0 > 950).length,
             source: l.sourceBaselines[0], caption: l.captionBaselines.length,
             logoTop: l.logoTop, size: l.size,
             editable: !document.getElementById('edCaption').hidden };
  }, REF);
  ok(noCap.bands === 6 && noCap.caption === 0 && !noCap.editable,
     `hiding the caption takes it off the card -> ${noCap.bands} bands of ink`);
  ok(noCap.source === 1367 && noCap.logoTop === 1417,
     `and the source drops into its clearance above the lockup -> baseline ${noCap.source}`);
  await page.evaluate(async () => {
    const t = document.getElementById('captionToggle');
    t.checked = true; t.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 200));
  });

  // ---- the quote's own punctuation
  const marks = await page.evaluate(async () => {
    const el = document.getElementById('edQuote');
    const commit = async (t) => {
      el.textContent = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('blur'));
      await new Promise((r) => setTimeout(r, 220));
      // The overlay mirrors the canvas's line breaks into the field, so the
      // committed text is read back the way readEditable() reads it.
      return el.textContent.replace(/\s+/g, ' ').trim();
    };
    return {
      bare: await commit('They told us it could not be done'),
      quoted: await commit('“Already quoted, thank you.”'),
      straight: await commit('"Straight quotes and it\'s an apostrophe"'),
    };
  });
  ok(marks.bare === '“They told us it could not be done”',
     `a quote typed without marks is set in them -> ${marks.bare}`);
  ok(marks.quoted === '“Already quoted, thank you.”',
     'one that already has them is left alone');
  ok(!/["']/.test(marks.straight) && marks.straight.startsWith('“')
     && /it’s/.test(marks.straight),
     `straight marks are converted, not doubled -> ${marks.straight}`);

  // ---- the toolbar is the quote's, not everything
  const tools = await page.evaluate(() => {
    // OFFERED, not DRAWN. The panel is three tabs now, so only one tab's
    // controls have a box at any moment and `offsetParent` answers "is this
    // the tab I am on" rather than "does this card have this control".
    // `closest('[hidden]')` is carousel.js's own answer, which the tab
    // filter deliberately never touches -- it is pure CSS on `data-tab`.
    const vis = (id) => {
      const el = document.getElementById(id);
      return !!(el && !el.closest('[hidden]'));
    };
    return {
      gone: ['fontSelect', 'eyebrowToggle', 'dekToggle', 'eyebrowRow', 'bubbleRow'].filter(vis),
      here: ['logoRow', 'gradToggle', 'inkRow', 'alignX', 'alignY', 'gradStrength', 'gradHeight',
             'quoteToggle', 'sourceToggle', 'captionToggle'].filter((id) => !vis(id)),
    };
  });
  ok(!tools.gone.length, `no eyebrow, dek, Bubbles or font control on a quote card `
     + `(${tools.gone.join(', ') || 'none'})`);
  ok(!tools.here.length, `logo, gradient, colour, alignment, placement and the three switches `
     + `are all there (missing: ${tools.here.join(', ') || 'none'})`);

  // ---- Place moves the quote stack, and only the stack
  // The same two shifts the headline card uses: Top puts the ink top on the
  // 100px safe margin, Centre halves it. The lockup does not travel with it,
  // the gaps inside the stack do not change, and the gradient follows Place
  // because it is derived from it.
  const placed = await page.evaluate(async (refText) => {
    // The sections above left their own copy in the field; put the reference
    // back, so the baselines being compared are the reference's.
    document.getElementById('edSource').textContent = 'First Last';
    document.getElementById('edCaption').textContent = 'Explanatory caption can go here';
    await window.__setQuote(refText);
    const out = {};
    for (const v of ['original', 'top', 'center', 'original']) {
      document.querySelector(`#alignY button[data-v="${v}"]`).click();
      await new Promise((r) => setTimeout(r, 320));
      const l = window.__card.layout();
      const key = out[v] ? v + '-again' : v;
      out[key] = { size: l.size, top: Math.round(l.top),
                   quote: Math.round(l.quoteBaselines[0]),
                   source: Math.round(l.sourceBaselines[0]),
                   caption: Math.round(l.captionBaselines[0]),
                   logoTop: l.logoTop, grad: window.__card.gradSide(),
                   on: window.__card.gradientOn() };
    }
    return out;
  }, REF);
  const gap = (p) => [p.source - p.quote, p.caption - p.source].join('/');
  ok(placed.original.quote === 1064 && placed.original.source === 1318 && placed.original.caption === 1367,
     'Bottom is the reference composition, untouched');
  ok(placed.top.top === 100 && placed.center.top > placed.top.top && placed.center.top < placed.original.top,
     `Top lands the ink on the safe margin and Centre halves the move `
     + `(${placed.top.top} / ${placed.center.top} / ${placed.original.top})`);
  ok(gap(placed.top) === gap(placed.original) && gap(placed.center) === gap(placed.original),
     `the stack moves as one: the gaps inside it are ${gap(placed.original)} at every placement`);
  ok([placed.top, placed.center].every((p) => p.logoTop === 1417 && p.size === placed.original.size),
     'the lockup stays where it is, and Place does not resize the quote');
  ok(placed.original.grad === 'bottom' && placed.top.grad === 'top'
     && placed.center.grad === 'none' && !placed.center.on,
     `the gradient follows Place -> ${placed.original.grad} / ${placed.top.grad} / ${placed.center.grad}`);
  ok(placed['original-again'].quote === 1064 && placed['original-again'].caption === 1367,
     'and going back to Bottom restores the reference exactly');

  // ---- five cards of two styles, each keeping its own work
  const mixed = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const type = async (id, t) => {
      const el = document.getElementById(id);
      el.textContent = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(200);
    };
    // card 2 is the quote card made earlier; give it known copy and a colour
    await type('edQuote', '“Card two is a quote.”');
    await type('edSource', 'Quote Source');
    window.__card.setInk('#363b43');
    window.__card.setLogo('black');
    await wait(200);
    // card 3: another headline
    window.__carousel.addCard('headline');
    await wait(300);
    await type('edHeadline', 'Card three is a headline');
    // card 4: another quote
    window.__carousel.setStyle('quote');
    await wait(400);
    await type('edQuote', '“Card four is also a quote.”');
    await wait(200);
    const read = async (i) => {
      window.__carousel.select(i);
      await wait(400);
      const l = window.__card.layout();
      return {
        style: window.__card.cardStyle(),
        // The PANEL, not the heading -- see the note above.
        panel: (document.querySelector(
        '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
          .dataset?.style || null,
        quote: document.getElementById('edQuote').textContent.replace(/\s+/g, ' ').trim(),
        head: document.getElementById('edHeadline').textContent.replace(/\s+/g, ' ').trim(),
        source: document.getElementById('edSource').textContent.trim(),
        // The DRAWN colour and the DRAWN mark: a card nobody has pinned
        // stores null for both, so state is not what this check is about.
        // Card two was pinned charcoal and black on purpose; card one was
        // never touched, and resolves to the card's own white.
        ink: window.__card.inkResolved(), logo: window.__card.logoResolved(),
        size: l.size,
      };
    };
    return { count: window.__carousel.count(),
             cards: [await read(0), await read(1), await read(2), await read(3)],
             again: await read(1) };
  });
  ok(mixed.count === 4, `four cards in one carousel -> ${mixed.count}`);
  ok(mixed.cards.map((c) => c.style).join(',') === 'headline,quote,headline,quote',
     `each keeps its style -> ${mixed.cards.map((c) => c.style).join(', ')}`);
  ok(mixed.cards.every((c) => c.panel === c.style),
     'and the toolbar follows the card that is selected');
  ok(mixed.cards[1].quote === '“Card two is a quote.”'
     && mixed.cards[3].quote === '“Card four is also a quote.”'
     && mixed.cards[2].head === 'Card three is a headline',
     'every card comes back with its own copy');
  ok(mixed.cards[1].ink === '#363b43' && mixed.cards[1].logo === 'black'
     && mixed.cards[0].ink === '#ffffff' && mixed.cards[0].logo === 'white',
     'and its own colour and lockup, which do not leak to its neighbours');
  ok(mixed.again.quote === mixed.cards[1].quote && mixed.again.source === 'Quote Source'
     && mixed.again.ink === '#363b43',
     'switching away and back restores the quote card exactly');

  // ---- it exports what it shows
  const exp = await page.evaluate(() => {
    const u = window.__card.exportURL();
    const bin = Uint8Array.from(atob(u.split(',')[1]), (ch) => ch.charCodeAt(0));
    let sampling = '?';
    for (let i = 2; i < 4000; ) {
      if (bin[i] !== 0xFF) { i++; continue; }
      const m = bin[i + 1];
      if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
        const n = bin[i + 9], comps = [];
        for (let c = 0; c < n; c++) comps.push(`${bin[i + 11 + c * 3] >> 4}x${bin[i + 11 + c * 3] & 15}`);
        sampling = comps.join(' ');
        break;
      }
      if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      i += 2 + ((bin[i + 2] << 8) | bin[i + 3]);
    }
    return { kb: Math.round(bin.length / 1024), sampling, jpeg: bin[0] === 0xFF && bin[1] === 0xD8 };
  });
  ok(exp.jpeg && exp.kb > 20 && exp.sampling === '1x1 1x1 1x1',
     `a quote card exports a full-colour JPEG -> ${exp.kb} KB, ${exp.sampling}`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
