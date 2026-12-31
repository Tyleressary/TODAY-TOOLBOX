// The Text card: a Libre Bodoni display headline over Source Sans 3 body
// copy on cream, with emphasis inside the copy.
//
// The geometry asserted here was measured off the supplied reference. That
// file is a 679x179 composite — about 130px per card for 1200 — so the
// margins are good to ±9 and the type sizes are confirmed by pitch, which
// averages the error out: 111 measured against the panel's 100/114 headline,
// and 65 against its 65/100 body.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  await page.evaluate(() => window.__carousel.setStyle('text'));
  await page.waitForTimeout(700);

  // ---- the reference's composition
  const ref = await page.evaluate(() => {
    const l = window.__card.layout();
    const ctx = document.getElementById('canvas').getContext('2d');
    const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
    // the ink top of the headline, scanned down from the top of the card
    let inkTop = null;
    for (let y = 40; y < 600 && inkTop === null; y++) {
      for (let x = 60; x < 1140; x++) {
        const [r, g, b] = px(x, y);
        if (r < 140 && g < 150 && b < 160) { inkTop = y; break; }
      }
    }
    return {
      style: window.__card.cardStyle(),
      headSize: l.size, bodySize: l.bodySize,
      headPitch: Math.round(l.headBaselines[1] - l.headBaselines[0]),
      bodyPitch: Math.round(l.bodyBaselines[1] - l.bodyBaselines[0]),
      paraGap: Math.round(l.bodyBaselines[3] - l.bodyBaselines[2]),
      starts: l.bodyStarts.filter(Boolean).length,
      headToBody: Math.round(l.bodyBaselines[0] - l.headBaselines[l.headBaselines.length - 1]),
      inkTop,
      logoTop: l.logoTop,
      bg: px(20, 20), corner: px(1180, 1480),
      // The DRAWN mark: a text card is AUTOMATIC and resolves to black,
      // which `blankDoc()` used to write down as a pin.
      // The DRAWN colour, not the stored one: a new card pins neither, so
      // `ink()` is null and `logo()` is null -- what is painted is what this
      // check is about. The same correction three suites needed when the
      // lockup became automatic.
      ink: window.__card.inkResolved(), logo: window.__card.logoResolved(),
      over: !!l.overflow,
    };
  });
  ok(ref.style === 'text' && ref.headSize === 100 && ref.bodySize === 65,
     `the card opens at the panel's own sizes -> headline ${ref.headSize}, body ${ref.bodySize}`);
  ok(ref.headPitch === 114 && ref.bodyPitch === 65,
     `with the reference's pitches -> ${ref.headPitch} and ${ref.bodyPitch} `
     + '(measured 111 and 65 on the reference)');
  ok(ref.paraGap === 92 && ref.starts === 3,
     `paragraphs are spaced 92 against 65 within one -> ${ref.paraGap}, over ${ref.starts} paragraphs`);
  // The reference's text cards ink at 231; matching the rest of the toolbox
  // was asked for instead, so the composition starts on the card's own top
  // margin -- the same inset a headline card placed Top uses.
  ok(near(ref.inkTop, 100, 4),
     `the block is top-anchored on the card's top margin -> ${ref.inkTop} against SAFE_TOP 100`);
  ok(near(ref.headToBody, 120, 2) && ref.logoTop === 1417,
     `headline to body ${ref.headToBody}, and the lockup is where it always is (${ref.logoTop})`);
  // The reference's cream was replaced by the one background every style
  // shares, so that a carousel of mixed cards reads as one set.
  ok(String(ref.bg) === '201,237,250' && String(ref.corner) === '201,237,250',
     `the toolbox's one flat background, the same the headline card shows `
     + `-> rgb(${ref.bg})`);
  ok(ref.ink === '#363b43' && ref.logo === 'black',
     `charcoal and the dark lockup, which is what this background takes `
     + `-> ${ref.ink}, ${ref.logo}`);
  ok(!ref.over, 'and the template copy fits without any shrinking');

  // ---- no scrim, no photo
  const bare = await page.evaluate(() => ({
    gradient: window.__card.gradientOn(),
    photo: !!window.__card.bgPan(),
  }));
  ok(!bare.gradient && !bare.photo, 'a text card draws no photo and no scrim');

  // ---- centred and left-aligned
  const layouts = await page.evaluate(async () => {
    const ctx = document.getElementById('canvas').getContext('2d');
    const span = (y0, y1) => {
      const d = ctx.getImageData(0, y0, 1200, y1 - y0).data;
      let lo = 1200, hi = -1;
      for (let x = 0; x < 1200; x++) {
        for (let y = 0; y < y1 - y0; y++) {
          const i = (y * 1200 + x) * 4;
          if (d[i] < 140 && d[i + 1] < 150 && d[i + 2] < 160) {
            if (x < lo) lo = x;
            if (x > hi) hi = x;
            break;
          }
        }
      }
      return [lo, hi];
    };
    const read = () => {
      const l = window.__card.layout();
      return [0, 1].map((i) => span(Math.round(l.headBaselines[i] - l.size * 0.72),
                                    Math.round(l.headBaselines[i] + l.size * 0.05)))
        .concat([span(Math.round(l.bodyBaselines[0] - l.bodySize * 0.7),
                      Math.round(l.bodyBaselines[0] + l.bodySize * 0.05))]);
    };
    const out = { centre: read() };
    window.__card.setAlign('left');
    await new Promise((r) => setTimeout(r, 400));
    out.left = read();
    window.__card.setAlign('center');
    await new Promise((r) => setTimeout(r, 400));
    return out;
  });
  ok(layouts.centre.every((s) => near((s[0] + s[1]) / 2, 600, 8)),
     `centred: headline and body both centre on the card -> `
     + layouts.centre.map((s) => Math.round((s[0] + s[1]) / 2)).join(', '));
  ok(layouts.left.every((s) => near(s[0], 100, 12)),
     `left-aligned: both start on the 100px margin -> ${layouts.left.map((s) => s[0]).join(', ')}`);

  // ---- emphasis, and that it is the drawn italic rather than a slant
  const em = await page.evaluate(async () => {
    const faces = (() => {
      const g = document.createElement('canvas').getContext('2d');
      const F = "'Source Sans 3 Canvas'";
      const w = (f) => { g.font = f; return g.measureText('italicize supporting details').width; };
      return { roman: +w(`400 65px ${F}`).toFixed(2), italic: +w(`italic 400 65px ${F}`).toFixed(2) };
    })();
    const el = document.getElementById('edBody');
    const pick = (needle) => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const k = n.data.indexOf(needle);
        if (k >= 0) {
          const r = document.createRange();
          r.setStart(n, k); r.setEnd(n, k + needle.length);
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
          return true;
        }
      }
      return false;
    };
    const before = window.__card.layout().bodyLines.join('|');
    pick('bold important phrases');
    window.__card.emphasise('bold');
    await new Promise((r) => setTimeout(r, 300));
    pick('italicize supporting details');
    window.__card.emphasise('italic');
    await new Promise((r) => setTimeout(r, 400));
    const paras = window.__card.bodyParas();
    const html = document.getElementById('edBody').innerHTML;
    return { faces, before, flags: [...new Set(paras[1].flags)].sort(),
             html: /<b>bold important phrases<\/b>/.test(html)
                && /<i>italicize supporting details<\/i>/.test(html),
             stored: /<b>/.test(window.__card.getState().text.body) };
  });
  ok(em.faces.italic !== em.faces.roman,
     `the italic is a drawn face, not a slant: it measures ${em.faces.italic} where the roman `
     + `measures ${em.faces.roman} — a synthetic oblique would be identical`);
  ok(em.html && String(em.flags) === '0,1,2',
     `bold and italic reach the canvas as per-character flags -> ${em.flags}`);
  ok(em.stored, 'and the emphasis is in the card document, so it survives being put away');

  // ---- paragraphs round-trip through the card document
  const round = await page.evaluate(async () => {
    const el = document.getElementById('edBody');
    el.innerHTML = '<div>First paragraph.</div><div>Second paragraph.</div><div>Third.</div>';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    const before = window.__card.layout();
    const doc = window.__card.getState();
    window.__card.setState(window.__card.blankDoc('headline'));
    await new Promise((r) => setTimeout(r, 300));
    window.__card.setState(doc);
    await new Promise((r) => setTimeout(r, 400));
    const after = window.__card.layout();
    return { paras: window.__card.bodyParas().length,
             before: before.bodyLines.join('|'), after: after.bodyLines.join('|'),
             starts: after.bodyStarts.filter(Boolean).length };
  });
  ok(round.paras === 3 && round.starts === 3 && round.before === round.after,
     `three paragraphs survive a round trip through the document -> "${round.after}"`);

  // ---- a paste keeps its paragraphs here, and loses them everywhere else
  const pasted = await page.evaluate(async () => {
    const drop = (id, text) => {
      const el = document.getElementById(id);
      el.focus();
      document.execCommand('selectAll');
      const dt = new DataTransfer();
      dt.setData('text', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    drop('edBody', 'First para with "quotes" and -- a dash.\n\nSecond para here.\nThird.');
    await new Promise((r) => setTimeout(r, 450));
    const paras = window.__card.bodyParas().map((p) => p.text);
    drop('edTextHead', 'A pasted  headline\nwith a line break');
    await new Promise((r) => setTimeout(r, 450));
    return { paras, head: window.__card.blockText(document.getElementById('edTextHead')) };
  });
  // Two paragraphs, because a blank line is a paragraph and a single newline
  // is a soft break inside one -- which is what the second paragraph carries.
  ok(pasted.paras.length === 2 && /\u201cquotes\u201d/.test(pasted.paras[0])
     && /and\u2014a dash/.test(pasted.paras[0]) && /\n/.test(pasted.paras[1]),
     `pasted copy keeps its own breaks, typeset on the way in -> ${pasted.paras.length} `
     + `paragraphs, "${pasted.paras[0]}"`);
  ok(!/\n/.test(pasted.head),
     `and a block that does not take paragraphs collapses the same paste to one line `
     + `-> "${pasted.head}"`);

  // ---- too much copy warns, rather than shrinking away
  // Through setState, which is how a card is LOADED: an edit that overflows
  // is refused at the keyboard (card-body.js covers that), so the sweep has
  // to be read on the path that can still hand the engine too much.
  const fit = await page.evaluate(async () => {
    const para = 'The storm came through just after midnight and by morning the whole '
               + 'street had changed, every tree down and every porch light out.';
    const out = [];
    for (const n of [1, 4, 9]) {
      const doc = window.__card.getState();
      doc.text.body = `<div>${para}</div>`.repeat(n);
      window.__card.setState(doc);
      await new Promise((r) => setTimeout(r, 450));
      const l = window.__card.layout();
      out.push({ n, head: l.size, body: l.bodySize, over: !!l.overflow,
                 warned: /Shorten text/.test(document.getElementById('sizeNote').textContent) });
    }
    return out;
  });
  ok(fit[0].head === 100 && fit[0].body === 65 && !fit[0].over,
     'one paragraph sits at the panel sizes, untouched');
  ok(fit[1].body < 65 && fit[1].body >= 52 && fit[1].head === 100 && !fit[1].over,
     `more copy steps the BODY down first, keeping the headline dominant -> `
     + `headline ${fit[1].head}, body ${fit[1].body}`);
  ok(fit[2].body === 52 && fit[2].head === 85 && fit[2].over && fit[2].warned,
     'and copy that cannot fit at the floor says so rather than shrinking on');

  // ---- an empty block holds its own place, and the two never overlap
  const empty = await page.evaluate(async () => {
    window.__card.setState(window.__card.blankDoc('text'));
    await new Promise((r) => setTimeout(r, 400));
    for (const id of ['edTextHead', 'edBody']) {
      const el = document.getElementById(id);
      el.innerHTML = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((r) => setTimeout(r, 500));
    const c = document.getElementById('canvas').getBoundingClientRect();
    const k = 1200 / c.width;
    const box = (id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { top: (r.top - c.top) * k, bottom: (r.bottom - c.top) * k };
    };
    const l = window.__card.layout();
    return { head: box('edTextHead'), body: box('edBody'),
             lines: l.blocks.map((b) => b.baselines.length),
             drawn: l.blocks.map((b) => b.lines.filter((x) => x.trim()).length) };
  });
  ok(empty.head.bottom <= empty.body.top + 1,
     `an empty headline reserves the two lines its placeholder takes, so the body's `
     + `placeholder sits below it rather than on top of it -> headline ends `
     + `${Math.round(empty.head.bottom)}, body starts ${Math.round(empty.body.top)}`);
  ok(empty.lines[0] === 2 && empty.drawn.join() === '0,0',
     `the reserved lines are blank, so the canvas still draws nothing -> `
     + `${empty.lines[0]} lines reserved, ${empty.drawn[0]} drawn`);

  // ---- either block can be switched off
  const optional = await page.evaluate(async () => {
    window.__card.setState(window.__card.blankDoc('text'));
    await new Promise((r) => setTimeout(r, 450));
    // Ink top, not baseline: each face sits on its own ascent above the
    // card's top margin, which is the thing that has to stay put.
    const inkTop = (b) => {
      if (!b.baselines.length) return null;
      const g = document.getElementById('canvas').getContext('2d');
      g.font = `${b.st.weight} ${b.size}px ${b.st.family}`;
      const m = g.measureText(b.lines[0] || 'H');
      return Math.round(b.baselines[0] - (m.actualBoundingBoxAscent || b.size * 0.75));
    };
    const read = () => {
      const l = window.__card.layout();
      return { head: l.blocks[0].visible, body: l.blocks[1].visible,
               headTop: Math.round(l.headBaselines[0] || 0),
               bodyTop: Math.round(l.bodyBaselines[0] || 0),
               topInk: inkTop(l.blocks.find((b) => b.visible && b.baselines.length)),
               hidden: ['edTextHead', 'edBody'].filter((id) => document.getElementById(id).hidden) };
    };
    const out = { both: read() };
    const set = async (id, on) => {
      const b = document.getElementById(id);
      b.checked = on;
      b.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 400));
    };
    await set('textHeadToggle', false);
    out.bodyOnly = read();
    await set('textHeadToggle', true);
    await set('bodyToggle', false);
    out.headOnly = read();
    await set('bodyToggle', true);
    out.back = read();
    return out;
  });
  ok(optional.bodyOnly.head === false && optional.bodyOnly.hidden.join() === 'edTextHead',
     'switching the headline off takes it off the card and off the overlay');
  ok(near(optional.bodyOnly.topInk, 100, 4) && near(optional.both.topInk, 100, 4),
     `and the body takes the top margin the headline had, because the stack is `
     + `top-anchored -> ink top ${optional.bodyOnly.topInk} with the headline off, `
     + `${optional.both.topInk} with it on`);
  ok(optional.headOnly.body === false && optional.headOnly.headTop === optional.both.headTop,
     'switching the body off leaves the headline exactly where it was');
  ok(optional.back.headTop === optional.both.headTop
     && optional.back.bodyTop === optional.both.bodyTop,
     'and switching both back on restores the composition');

  // ---- the display headline has a choice of the two committed families
  const fonts = await page.evaluate(async () => {
    window.__card.setState(window.__card.blankDoc('text'));
    await new Promise((r) => setTimeout(r, 450));
    const read = () => {
      const l = window.__card.layout();
      const b = l.blocks[0];
      const g = document.getElementById('canvas').getContext('2d');
      g.font = `${b.st.weight} ${b.size}px ${b.st.family}`;
      const m = g.measureText(b.lines[0] || 'H');
      return { family: b.st.family, size: l.size, leading: b.st.leading,
               inkTop: Math.round(b.baselines[0] - m.actualBoundingBoxAscent),
               copy: document.getElementById('edTextHead').textContent.replace(/\s+/g, ' ') };
    };
    const sel = document.getElementById('fontSelect');
    const pick = async (v) => {
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 450));
      return read();
    };
    const serif = read();
    const sans = await pick('sans');
    // typed into, the copy is the writer's and is never swapped again
    const el = document.getElementById('edTextHead');
    el.textContent = 'My own headline';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 350));
    const mine = await pick('serif');
    // and the headline card keeps its own font
    window.__card.setCardStyle('headline');
    await new Promise((r) => setTimeout(r, 400));
    const onHeadline = { sel: sel.value, family: window.__card.headStyle().family };
    // back to a text card, which is what the rest of the suite is standing on
    window.__card.setState(window.__card.blankDoc('text'));
    await new Promise((r) => setTimeout(r, 450));
    return { serif, sans, mine, onHeadline };
  });
  ok(/Libre Bodoni/.test(fonts.serif.family) && /Source Sans/.test(fonts.sans.family),
     `the display headline switches family -> ${fonts.sans.family}`);
  ok(fonts.sans.size === 100 && fonts.sans.leading === 1.14
     && near(fonts.sans.inkTop, fonts.serif.inkTop, 3),
     `at the panel's own 100/114 either way, starting on the same margin -> `
     + `${fonts.sans.size}/${fonts.sans.leading}, ink top ${fonts.sans.inkTop} against `
     + `${fonts.serif.inkTop}`);
  ok(/Source Sans 3 Black/.test(fonts.sans.copy) && fonts.mine.copy === 'My own headline',
     `untouched template copy names the face it is set in, and copy that has been `
     + `typed is never overwritten -> "${fonts.mine.copy}"`);
  ok(fonts.onHeadline.sel === 'sans' && /Source Sans/.test(fonts.onHeadline.family),
     'and the headline card keeps its own font: one control, a choice per style');

  // ---- the toolbar is the text card's
  const tools = await page.evaluate(() => {
    // OFFERED, not DRAWN -- see tests/card-quote.js, where the same change
    // is explained: a tab shows one group of controls at a time, so
    // `offsetParent` no longer answers what this check is asking.
    const vis = (id) => { const e = document.getElementById(id); return !!(e && !e.closest('[hidden]')); };
    return {
      title: document.getElementById('toolsTitle').textContent,
      panel: (document.querySelector(
        '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
        .dataset?.style || null,
      gone: ['uploadRow', 'gradToggle', 'gradStrength', 'gradHeight', 'inkRow', 'alignY',
             'eyebrowToggle', 'eyebrowRow', 'bubbleRow', 'quoteToggle'].filter(vis),
      here: ['logoRow', 'alignX', 'boldBtn', 'italicBtn', 'fontSelect',
             'textHeadToggle', 'bodyToggle'].filter((id) => !vis(id)),
    };
  });
  ok(tools.panel === 'text' && !tools.gone.length,
     `no image, scrim, place, eyebrow, dek, bubble or quote control on a text card `
     + `(${tools.gone.join(', ') || 'none'})`);
  ok(!tools.here.length,
     `logo, the layout selector, the emphasis buttons, the font and both Show `
     + `boxes are all there (missing: ${tools.here.join(', ') || 'none'})`);

  // ---- it exports what it shows
  const exp = await page.evaluate(() => {
    const u = window.__card.exportURL();
    const bin = Uint8Array.from(atob(u.split(',')[1]), (c) => c.charCodeAt(0));
    let sampling = '?';
    for (let i = 2; i < 4000; ) {
      if (bin[i] !== 0xFF) { i++; continue; }
      const m = bin[i + 1];
      if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
        const n = bin[i + 9], c = [];
        for (let k = 0; k < n; k++) c.push(`${bin[i + 11 + k * 3] >> 4}x${bin[i + 11 + k * 3] & 15}`);
        sampling = c.join(' ');
        break;
      }
      if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      i += 2 + ((bin[i + 2] << 8) | bin[i + 3]);
    }
    return { kb: Math.round(bin.length / 1024), jpeg: bin[0] === 0xFF && bin[1] === 0xD8, sampling };
  });
  ok(exp.jpeg && exp.kb > 20 && exp.sampling === '1x1 1x1 1x1',
     `a text card exports a full-colour JPEG -> ${exp.kb} KB, ${exp.sampling}`);

  // ---- three styles in one carousel, each keeping its own
  const mixed = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const type = async (id, t) => {
      const el = document.getElementById(id);
      el.textContent = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(260);
    };
    // the live text card first
    await type('edTextHead', 'The text card');
    window.__carousel.addCard('headline');
    await wait(350);
    await type('edHeadline', 'The headline card');
    window.__carousel.addCard('quote');
    await wait(350);
    await type('edQuote', '“The quote card.”');
    await wait(300);
    const read = async (i) => {
      window.__carousel.select(i);
      await wait(420);
      return { style: window.__card.cardStyle(),
               panel: (document.querySelector(
        '.tool-panel[data-style]:not([hidden]):not([data-style="shared"])') || {})
                 .dataset?.style || null,
               head: document.getElementById('edTextHead').textContent,
               body: document.getElementById('edBody').textContent.slice(0, 20),
               bg: (() => { const d = document.getElementById('canvas').getContext('2d')
                              .getImageData(20, 20, 1, 1).data; return `${d[0]},${d[1]},${d[2]}`; })() };
    };
    const n = window.__carousel.count();
    return { n, cards: [await read(n - 3), await read(n - 2), await read(n - 1)] };
  });
  ok(mixed.cards.map((c) => c.style).join(',') === 'text,headline,quote',
     `three styles in one carousel -> ${mixed.cards.map((c) => c.style).join(', ')}`);
  ok(mixed.cards[0].head === 'The text card'
     && mixed.cards.every((c) => c.bg === '201,237,250'),
     'each card keeps its own copy, and all three share the one background');
  ok(mixed.cards.every((c) => c.panel === c.style),
     'and the toolbar follows whichever is selected');

  /* ---------------- Place: Top, Center, Bottom ---------------- */

  // THE BLOCK IS BUILT AT THE HEAD AND MOVED DOWN AS ONE, inside the slack
  // its own copy leaves between its ink bottom and the lockup's protected
  // zone. Top is the design the three supplied references show and is the
  // default, so it spends nothing and the recorded export holds.
  //
  // It writes `textPlace` and NEVER `align.v`: that field describes a
  // BOTTOM-anchored composition, where `original` is the foot, and it feeds
  // four shared readers including the one that moves a brand's lockup to the
  // opposite end from the type. The check below is what says it stayed out
  // of them.
  await page.evaluate(() => window.__carousel.setStyle('text'));
  await page.waitForTimeout(600);

  const place = await page.evaluate(async () => {
    const api = window.__card;
    const c = document.getElementById('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    const tick = () => new Promise((s) => setTimeout(s, 180));
    // The copy's OWN drawn ink band, stopping above the lockup so the mark
    // is never mistaken for the type -- state is not a picture.
    const ink = () => {
      const d = g.getImageData(0, 0, 1200, 1380).data;
      let top = null, bot = null;
      for (let y = 0; y < 1380; y++) {
        let hit = false;
        for (let x = 60; x < 1140; x += 2) {
          const i = (y * 1200 + x) * 4;
          if (d[i] < 140 && d[i + 1] < 150 && d[i + 2] < 160) { hit = true; break; }
        }
        if (hit) { if (top === null) top = y; bot = y; }
      }
      return { top, bot };
    };
    const rows = [];
    for (const v of ['top', 'center', 'bottom']) {
      api.setTextPlace(v); await tick(); await tick();
      const l = api.layout();
      rows.push({ v, shift: api.textShift(), ...ink(),
                  lTop: Math.round(l.top), lBottom: Math.round(l.bottomInk),
                  rawTop: l.rawTop, over: l.over, alignV: api.align.v,
                  lit: [...document.getElementById('textPlaceY').children]
                    .find((x) => x.classList.contains('active')).dataset.v });
    }
    api.setTextPlace('top'); await tick();
    return rows;
  });
  const at = (v) => place.find((r) => r.v === v);
  // The existing top-anchor assertion above must not move, and this says the
  // default is still it: nothing spent, ink on the card's own margin.
  ok(at('top').shift === 0 && near(at('top').top, 100, 4),
     `Top is the default and spends nothing -> shift ${at('top').shift}, ink top ${at('top').top}`);
  // The slack is logoGuard() - the copy's own bottom, and Bottom spends all
  // of it: the last ink lands ON the guard, never past it.
  ok(at('bottom').lBottom === 1317 && at('bottom').shift === 1317 - at('top').lBottom,
     `Bottom spends the whole slack -> ${at('bottom').shift}px, ink bottom on logoGuard ${at('bottom').lBottom}`);
  ok(Math.abs(at('center').shift - at('bottom').shift / 2) < 0.51,
     `Centre splits it -> ${at('center').shift} against half of ${at('bottom').shift}`);
  ok(place.every((r) => r.rawTop === 100),
     'rawTop stays the ANCHOR at every placement, never where Place moved it');
  ok(place.every((r) => r.lit === r.v),
     'and the buttons say which one is drawn');
  // THE FOUR SHARED READERS ARE UNTOUCHED, which is the whole reason this is
  // its own field: a text card's align.v never leaves 'original'.
  ok(place.every((r) => r.alignV === 'original'),
     `align.v is never written by this control -> "${at('bottom').alignV}" at every placement`);

  // A card LOADED past the limit is not an edit and is not refused -- it is
  // clipped and flagged, the rule this suite already records. There is no
  // slack to spend, so Place spends nothing and the composition is the one
  // it always was.
  const over = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 180));
    const base = JSON.parse(JSON.stringify(api.getState()));
    api.setState({ ...base, textPlace: 'bottom', text: { ...base.text,
      body: '<div>' + ('Copy that cannot fit on this card at any size in the ladder. '.repeat(22)) + '</div>' } });
    await tick(); await tick();
    const l = api.layout();
    const r = { stored: api.textPlace(), shift: api.textShift(), over: l.over,
                top: Math.round(l.top), hidden: !!l.hidden,
                note: document.getElementById('sizeNote').textContent.trim() };
    api.setState(base); await tick(); await tick();
    return r;
  });
  ok(over.over && over.hidden && over.shift === 0 && over.top === 100
     && /Shorten text/.test(over.note),
     `copy with no slack is clipped and warned, and Place spends nothing -> `
     + `stored "${over.stored}", shift ${over.shift}, ink top ${over.top}`);

  /* ---- A DROPPED LINE IS NOT A FIT, AT ANY SIZE ABOVE THE FLOOR ---- */

  // THE BUG THIS PINS. The sweep's acceptance test used to read
  // `!over && !(withImage.length && hidden)`, so a layout that DROPPED A
  // LINE counted as fitted whenever no picture was in the flow -- and
  // `hidden` and `over` are not the same question, because `hidden`
  // measures every line against 'Hg' and `over` measures the last line's
  // own ink. Found on the Jenna & Sheinelle card, whose face sets the
  // shared template copy one line longer: the body clipped a line at 65px,
  // the TOP of its own ladder, and the sweep stopped there rather than
  // taking the step it already had.
  //
  // The invariant is searched rather than asserted on one hand-picked
  // string: over a range of copy lengths, a clipped line may only ever
  // appear once the body is at its floor of 52 and the ink is genuinely
  // over. Anything else means the ladder stopped early.
  const ladder = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 140));
    const base = JSON.parse(JSON.stringify(api.getState()));
    const unit = 'The ladder exists so that copy one line too long is set '
               + 'smaller rather than cut. ';
    const rows = [];
    for (let n = 6; n <= 26; n += 2) {
      api.setState({ ...base, textPlace: 'top',
        text: { ...base.text, body: '<div>' + unit.repeat(n) + '</div>' } });
      await tick(); await tick();
      const l = api.layout();
      rows.push({ n, body: l.bodySize, hidden: !!(l.hidden && l.hidden.lines),
                  over: !!l.over });
    }
    api.setState(base); await tick(); await tick();
    return rows;
  });
  const earlyClip = ladder.filter((r) => r.hidden && r.body > 52);
  ok(earlyClip.length === 0,
     'a line is never dropped while the body still has a step left -> '
     + (earlyClip.length ? JSON.stringify(earlyClip)
        : `${ladder.length} lengths, none clipped above the floor`));
  // AND THE CHECK IS NOT VACUOUS: the walk must actually have been taken,
  // or the assertion above would hold for a sweep that never ran.
  const stepped = ladder.filter((r) => r.body < 65 && !r.over);
  ok(stepped.length > 0,
     `and the walk is really taken -> ${stepped.length} of ${ladder.length} `
     + `lengths set below 65px without overflowing `
     + `(${stepped.slice(0, 4).map((r) => r.body).join(', ')}…)`);

  /* ---- THE MARK DOES NOT MOVE ON A BRAND THAT DOES NOT ASK IT TO ---- */

  // Place can move the LOCKUP on a brand whose record sets `logoOpposite`.
  // This card has no brand record at all, so the mark stays at the foot and
  // `rawTop` stays on the card's own top margin at every placement -- which
  // is what says textBand() is still the expression it always evaluated
  // here, and why every recorded hash and all six default exports hold.
  const mark = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 180));
    const out = [];
    for (const v of ['top', 'center', 'bottom']) {
      api.setTextPlace(v); await tick();
      const l = api.layout();
      out.push({ v, y0: Math.round(api.logoMarkRect().y0), rawTop: Math.round(l.rawTop) });
    }
    api.setTextPlace('top'); await tick();
    return out;
  });
  ok(mark.every((r) => r.y0 === mark[0].y0) && mark.every((r) => r.rawTop === 100),
     'an unbranded card keeps its mark at the foot and its anchor on the top '
     + `margin at every placement -> mark ${mark[0].y0}, rawTop ${mark.map((r) => r.rawTop).join('/')}`);

  // The caret has to stay on the glyphs at every placement: the body is the
  // one block the overlay WRAPS FOR ITSELF, so this is the standing check.
  const caret = await page.evaluate(async () => {
    const api = window.__card;
    const cv = document.getElementById('canvas');
    const tick = () => new Promise((s) => setTimeout(s, 180));
    const toClient = (x, y) => {
      const b = cv.getBoundingClientRect();
      return { x: b.left + (x / 1200) * b.width, y: b.top + (y / 1500) * b.height };
    };
    const out = [];
    for (const v of ['top', 'center', 'bottom']) {
      api.setTextPlace(v); await tick(); await tick();
      const l = api.layout();
      const body = l.blocks.find((x) => x.name === 'body');
      const hits = [];
      for (const i of [0, Math.floor(body.baselines.length / 2), body.baselines.length - 1]) {
        const bl = body.baselines[i];
        if (bl == null) continue;
        const pt = toClient(600, bl - l.bodySize * 0.3);
        const rng = document.caretRangeFromPoint(pt.x, pt.y);
        hits.push(!!(rng && rng.startContainer.nodeType === 3));
      }
      out.push({ v, hits });
    }
    api.setTextPlace('top'); await tick();
    return out;
  });
  ok(caret.every((r) => r.hits.length === 3 && r.hits.every(Boolean)),
     'the caret lands on the glyphs at all three placements, first line, middle and last');

  // A picture in flow is part of the stack, so its band travels with the
  // copy -- and so do the insertion points a drop is judged against, which
  // slotBoundaries() probes with the bands OUT and therefore has to rebase.
  const band = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 180));
    const base = JSON.parse(JSON.stringify(api.getState()));
    api.setState({ ...base, text: { ...base.text,
      textHead: 'A short headline',
      body: '<div>One short paragraph.</div><div>And a second one.</div>' } });
    await tick(); await tick();
    const cv = document.createElement('canvas');
    cv.width = 800; cv.height = 600;
    const q = cv.getContext('2d'); q.fillStyle = '#c33'; q.fillRect(0, 0, 800, 600);
    const img = await new Promise((s) => {
      const i = new Image(); i.onload = () => s(i); i.src = cv.toDataURL('image/png');
    });
    api.setSupportImage(img, 'vertical', 'photo');
    await tick(); await tick();
    const rows = [];
    for (const v of ['top', 'center', 'bottom']) {
      api.setTextPlace(v); await tick(); await tick();
      const l = api.layout();
      const fr = api.supportFrame('photo');
      rows.push({ v, shift: api.textShift(),
                  bandY: l.bands && l.bands.photo ? Math.round(l.bands.photo.y) : null,
                  frameY: fr ? Math.round(fr.y0) : null,
                  slots: (api.supportSlots() || []).map((y) => Math.round(y)) });
    }
    api.setTextPlace('top');
    api.setState(base);
    await tick(); await tick();
    return rows;
  });
  const bAt = (v) => band.find((r) => r.v === v);
  ok(band.every((r) => r.bandY !== null && r.frameY === r.bandY),
     'a picture in flow is drawn from the band the layout moved, at every placement');
  ok(near(bAt('center').bandY - bAt('top').bandY, bAt('center').shift, 1)
     && near(bAt('bottom').bandY - bAt('top').bandY, bAt('bottom').shift, 1),
     `and it travels by exactly the shift -> band ${bAt('top').bandY} / `
     + `${bAt('center').bandY} / ${bAt('bottom').bandY}`);
  ok(bAt('top').slots.length === bAt('bottom').slots.length
     && bAt('top').slots.every((y, i) =>
          near(bAt('bottom').slots[i] - y, bAt('bottom').shift, 1)),
     `the drop boundaries follow too, so a drop lands where the pointer is `
     + `-> ${bAt('top').slots.join(', ')} then ${bAt('bottom').slots.join(', ')}`);

  // A list is four formats of the same block, so its markers move with it.
  const list = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 180));
    api.setListStyle('bullet'); await tick(); await tick();
    const out = {};
    for (const v of ['top', 'center', 'bottom']) {
      api.setTextPlace(v); await tick(); await tick();
      const body = api.layout().blocks.find((x) => x.name === 'body');
      out[v] = api.listRows().map((r) => Math.round(r.baseline - body.baselines[0]));
    }
    api.setListStyle('plain'); api.setTextPlace('top'); await tick();
    return out;
  });
  ok(list.top.length > 1 && JSON.stringify(list.top) === JSON.stringify(list.center)
     && JSON.stringify(list.top) === JSON.stringify(list.bottom),
     `a list's markers keep their own lines at every placement -> ${list.top.join(', ')}`);

  // The placement is the card's, so it saves, reloads and duplicates; and a
  // record saved before this comes back at the head, where it already drew.
  const trip = await page.evaluate(async () => {
    const api = window.__card;
    const tick = () => new Promise((s) => setTimeout(s, 180));
    api.setTextPlace('center'); await tick(); await tick();
    const st = JSON.parse(JSON.stringify(api.getState()));
    api.setTextPlace('top'); await tick();
    api.setState(st); await tick(); await tick();
    const back = { stored: api.textPlace(), shift: api.textShift(),
                   lit: [...document.getElementById('textPlaceY').children]
                     .find((x) => x.classList.contains('active')).dataset.v };
    const legacy = { ...st }; delete legacy.textPlace;
    api.setState(legacy); await tick(); await tick();
    const old = { stored: api.textPlace(), shift: api.textShift() };
    api.setTextPlace('top'); await tick();
    return { back, old };
  });
  ok(trip.back.stored === 'center' && trip.back.shift > 0 && trip.back.lit === 'center',
     `a placement survives a save and a reload -> ${trip.back.stored}, ${trip.back.shift}px`);
  ok(trip.old.stored === 'top' && trip.old.shift === 0,
     'and a record saved before this comes back at the head, unmoved');

  // The control is the TEXT card's own, and the shared Place is not on it.
  const where = await page.evaluate(async () => {
    const vis = () => [...document.querySelectorAll(
      '.card-tools .tool-panel:not([hidden]) .control-group:not([hidden])')]
      .map((g) => [...g.classList].find((c) => c.startsWith('ctl-')));
    const out = {};
    for (const style of ['text', 'headline', 'quote', 'meme']) {
      window.__carousel.setStyle(style);
      await new Promise((s) => setTimeout(s, 180));
      out[style] = { own: vis().includes('ctl-text-place'), shared: vis().includes('ctl-place') };
    }
    window.__carousel.setStyle('text');
    await new Promise((s) => setTimeout(s, 180));
    out.label = document.getElementById('textPlaceLabel').textContent.trim();
    out.buttons = [...document.getElementById('textPlaceY').children].map((b) => b.textContent.trim());
    return out;
  });
  ok(where.text.own && !where.text.shared
     && !where.headline.own && where.headline.shared
     && !where.quote.own && where.quote.shared
     && !where.meme.own && !where.meme.shared,
     'the text card has its own Place and not the shared one; the others are unchanged');
  ok(where.label === 'Place' && where.buttons.join(',') === 'Top,Center,Bottom',
     `the same word the other cards use -> "${where.label}": ${where.buttons.join(' / ')}`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
