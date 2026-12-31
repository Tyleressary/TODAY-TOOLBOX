// Bold and italic, on every card style.
//
// What the suite is really checking is that one mechanism serves all of them:
// the browser writes the markup, the canvas reads it as per-character flags,
// and the document carries it. So the checks are made through the real
// buttons and the real selection, read back off the drawn canvas and the
// stored document rather than off the DOM alone.
const { chromium } = require('playwright');
const crypto = require('crypto');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= t;

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().blocks.length);
  await page.waitForTimeout(900);

  // Helpers installed in the page: one selection, one emphasis, one read of
  // what the canvas was told to draw.
  await page.evaluate(() => {
    window.T = {
      el: (id) => document.getElementById(id),
      pickAll: (id) => {
        const el = document.getElementById(id);
        el.focus();
        const r = document.createRange();
        r.selectNodeContents(el);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        return el;
      },
      pick: (id, needle) => {
        const el = document.getElementById(id);
        el.focus();
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const k = n.data.indexOf(needle);
          if (k < 0) continue;
          const r = document.createRange();
          r.setStart(n, k); r.setEnd(n, k + needle.length);
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
          return true;
        }
        return false;
      },
      // What the canvas was handed for one block: the face, and the flags per
      // line if any character carries emphasis.
      block: (id) => {
        const b = window.__card.layout().blocks.find((x) => x.el.id === id);
        if (!b) return null;
        return { size: b.size, weight: b.st.weight, family: b.st.family,
                 lines: b.lines.slice(), baselines: b.baselines.slice(),
                 flags: b.flags ? b.flags.map((f) => [...new Set(f)].sort().join('')) : null };
      },
      // Ink extents on one line of the card, in canvas pixels: what was
      // actually drawn, as opposed to what was asked for.
      ink: (id, line = 0, light = true) => {
        const b = window.__card.layout().blocks.find((x) => x.el.id === id);
        if (!b || !b.baselines.length) return null;
        const c = document.getElementById('canvas');
        const base = b.baselines[line], size = b.size;
        const y0 = Math.max(0, Math.round(base - size * 0.85));
        const y1 = Math.min(c.height - 1, Math.round(base + size * 0.3));
        const g = c.getContext('2d');
        const d = g.getImageData(0, y0, c.width, y1 - y0 + 1).data;
        let min = 1e9, max = -1;
        for (let y = 0; y <= y1 - y0; y++) {
          for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            const on = light ? (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235)
                             : (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90);
            if (!on) continue;
            if (x < min) min = x;
            if (x > max) max = x;
          }
        }
        return max < 0 ? null : { x0: min, x1: max, w: max - min };
      },
      // The same line's box in the overlay, in canvas pixels, so the two can
      // be compared: this is where the caret and the selection will land.
      boxOf: (id) => {
        const el = document.getElementById(id);
        const c = document.getElementById('canvas');
        const cr = c.getBoundingClientRect();
        const k = c.width / cr.width;
        const r = document.createRange();
        r.selectNodeContents(el);
        const rect = r.getBoundingClientRect();
        return { x0: (rect.left - cr.left) * k, x1: (rect.right - cr.left) * k };
      },
      hash: () => {
        const c = document.getElementById('canvas');
        return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      },
      allowed: () => window.__card.emphasisAllowed(),
      btn: (id) => {
        const b = document.getElementById(id);
        return { disabled: b.disabled, active: b.classList.contains('active'), title: b.title };
      },
    };
  });
  const T = (fn, ...a) => page.evaluate(({ fn, a }) => window.T[fn](...a), { fn, a });
  const wait = (ms = 350) => page.waitForTimeout(ms);
  const style = async (k) => { await page.click(`.style-btn[data-style="${k}"]`); await wait(500); };
  const hash = async () => {
    const d = await page.evaluate(() => [...window.T.hash()]);
    return crypto.createHash('sha256').update(Buffer.from(d)).digest('hex').slice(0, 16);
  };

  // ---- one pair of buttons, in the shared panel, on every style
  const where = await page.evaluate(() => ({
    count: document.querySelectorAll('#boldBtn, #italicBtn').length,
    shared: !!document.querySelector('#panelShared .ctl-emphasis'),
    styles: document.querySelector('.ctl-emphasis').getAttribute('data-styles'),
  }));
  ok(where.count === 2 && where.shared && where.styles === null,
     'one Bold and one Italic button, in the shared panel with no style limit '
     + `-> ${where.count} buttons, data-styles ${where.styles}`);

  const onEvery = {};
  for (const k of ['headline', 'quote', 'text']) {
    await style(k);
    // OFFERED, not DRAWN. Emphasis is on the inspector's Text tab, so
    // `offsetParent` would answer "is that the tab I am on" rather than
    // "does this style have the buttons" -- which is the question.
    // `closest('[hidden]')` is `syncStyleBar()`'s own answer and the tab
    // filter is pure CSS on `data-tab`, so the two cannot be confused.
    onEvery[k] = await page.evaluate(() =>
      ['boldBtn', 'italicBtn'].every((id) => !document.getElementById(id).closest('[hidden]')));
  }
  ok(Object.values(onEvery).every(Boolean),
     `the same controls are on the headline, quote and text toolbars -> `
     + Object.entries(onEvery).map(([k, v]) => `${k} ${v ? 'yes' : 'no'}`).join(', '));

  // ---- what each face can actually do, which is what the buttons offer
  await style('headline');
  await page.evaluate(() => window.T.pickAll('edHeadline'));
  await wait(200);
  const head = { allow: await T('allowed'), b: await T('btn', 'boldBtn'), i: await T('btn', 'italicBtn') };
  ok(!head.allow.bold && head.allow.italic && head.b.disabled && !head.i.disabled,
     'a Black headline has no bolder weight to go to, so B is disabled and I is not');
  ok(/heaviest weight/.test(head.b.title),
     `and it says why rather than failing silently -> "${head.b.title}"`);

  await page.evaluate(() => window.T.pickAll('edDek'));
  await wait(200);
  const dek = await T('allowed');
  ok(dek.bold && dek.italic, 'the dek is Medium, so both are offered there');

  await style('text');
  await page.evaluate(() => window.T.pickAll('edTextHead'));
  await wait(200);
  const bodoni = { allow: await T('allowed'), i: await T('btn', 'italicBtn') };
  ok(!bodoni.allow.bold && !bodoni.allow.italic && /no italic/.test(bodoni.i.title),
     'Libre Bodoni stops at Bold and has no italic file, so neither is offered '
     + `-> "${bodoni.i.title}"`);
  await page.evaluate(() => window.T.pickAll('edBody'));
  await wait(200);
  const body = await T('allowed');
  ok(body.bold && body.italic, 'the body copy is Regular, so both are');

  // ---- bold is drawn, and the overlay goes with it
  await style('headline');
  await wait(300);
  const plainInk = await T('ink', 'edDek');
  const plainBox = await T('boxOf', 'edDek');
  const before = await hash();
  await page.evaluate(() => { window.T.pickAll('edDek'); window.__card.emphasise('bold'); });
  await wait(500);
  const boldInk = await T('ink', 'edDek');
  const boldBox = await T('boxOf', 'edDek');
  const boldBlock = await T('block', 'edDek');
  const boldMarkup = await page.evaluate(() => document.getElementById('edDek').innerHTML);
  // [\s\S] rather than . : the dek wraps, and the overlay carries the canvas's
  // break as a newline inside the <b>.
  ok(/^<b>[\s\S]*<\/b>$/.test(boldMarkup) && boldBlock.flags.every((f) => f === '1'),
     `bolding the dek reaches the canvas as flags on every line it wraps to `
     + `-> markup ${boldMarkup.slice(0, 12)}…, flags ${boldBlock.flags}`);
  ok(boldInk.w > plainInk.w + 4,
     `and it is drawn heavier: the line inks ${boldInk.w}px where it inked ${plainInk.w}px`);
  ok(near(boldInk.x0, boldBox.x0, 8) && near(boldInk.x1, boldBox.x1, 8),
     `the overlay box follows the drawn glyphs, so the caret still lands on them `
     + `-> ink ${Math.round(boldInk.x0)}..${Math.round(boldInk.x1)}, box `
     + `${Math.round(boldBox.x0)}..${Math.round(boldBox.x1)}`);
  ok(await hash() !== before, 'the card repaints: emphasis is in the pixels, not only in the DOM');

  // ---- italic is a cut face, not a slant
  const faces = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const F = "'Source Sans 3 Canvas'";
    const w = (f) => { g.font = f; return +g.measureText('Redevelopment').width.toFixed(2); };
    return { roman: w(`900 65px ${F}`), italic: w(`italic 900 65px ${F}`) };
  });
  ok(faces.roman !== faces.italic,
     `the italic is the committed face: it measures ${faces.italic} at Black 65 where the roman `
     + `measures ${faces.roman} -- a synthetic oblique would be identical`);
  const ital = await page.evaluate(async () => {
    window.T.pick('edHeadline', 'Source Sans 3');
    window.__card.emphasise('italic');
    await new Promise((r) => setTimeout(r, 400));
    return { markup: /<i>Source Sans 3<\/i>/.test(document.getElementById('edHeadline').innerHTML),
             flags: window.T.block('edHeadline').flags.join('|') };
  });
  ok(ital.markup && /2/.test(ital.flags),
     `an italic phrase inside a headline reaches the canvas on the line that holds it `
     + `-> ${ital.flags}`);

  // ---- bold a Black headline anyway and nothing happens to the type
  const refused = await page.evaluate(async () => {
    const was = window.T.block('edHeadline');
    window.T.pickAll('edHeadline');
    window.__card.emphasise('bold');
    await new Promise((r) => setTimeout(r, 350));
    const now = window.T.block('edHeadline');
    return { sameWeight: was.weight === now.weight, size: was.size === now.size,
             markup: !/<b>/.test(document.getElementById('edHeadline').innerHTML) };
  });
  ok(refused.sameWeight && refused.size && refused.markup,
     'asking for bold where the face has none is refused outright, rather than setting it lighter');

  // ---- it is part of the card, and it survives the carousel
  const kept = await page.evaluate(async () => {
    // Card one: this headline, with its italic phrase. Keep it.
    document.getElementById('keepCard')?.click();
    await new Promise((r) => setTimeout(r, 400));
    return window.__carousel.count();
  });
  await style('quote');
  await page.evaluate(async () => {
    window.T.pick('edQuote', 'longer quotes');
    window.__card.emphasise('italic');
    await new Promise((r) => setTimeout(r, 450));
  });
  await wait(400);
  const two = await page.evaluate(() => ({
    cards: window.__carousel.count(),
    quote: window.__carousel.stateOf(window.__carousel.count() - 1).text.quote,
  }));
  ok(two.cards === kept + 1 && /<i>longer quotes<\/i>/.test(two.quote),
     `a quote card keeps its own emphasis in its own document -> ${two.cards} cards`);

  const roundTrip = await page.evaluate(async () => {
    const back = async (i) => {
      document.querySelectorAll('.card-slot .card-thumb')[i].click();
      await new Promise((r) => setTimeout(r, 500));
      return { style: window.__card.cardStyle(),
               headline: document.getElementById('edHeadline').innerHTML,
               quote: document.getElementById('edQuote').innerHTML,
               flags: (window.T.block('edHeadline') || window.T.block('edQuote')).flags };
    };
    const a = await back(0);
    const b = await back(1);
    const a2 = await back(0);
    return { a, b, a2 };
  });
  ok(/<i>Source Sans 3<\/i>/.test(roundTrip.a.headline)
     && /<i>longer quotes<\/i>/.test(roundTrip.b.quote)
     && roundTrip.a.headline === roundTrip.a2.headline,
     'switching between the two cards and back leaves each one\'s emphasis exactly as it was');
  ok(roundTrip.a2.flags && roundTrip.a2.flags.some((f) => /2/.test(f)),
     `and the canvas is drawing it again on the way back -> ${roundTrip.a2.flags}`);

  // ---- the export carries it
  const exported = await page.evaluate(async () => {
    const url = () => window.__card.exportURL();
    const em = url();
    window.T.pick('edHeadline', 'Source Sans 3');
    window.__card.emphasise('italic');       // off again: the phrase was italic
    await new Promise((r) => setTimeout(r, 450));
    const plain = url();
    return { same: em === plain, still: /<i>/.test(document.getElementById('edHeadline').innerHTML),
             jpeg: /^data:image\/jpeg/.test(em) };
  });
  ok(exported.jpeg && !exported.same && !exported.still,
     'the exported JPG is the emphasised card rather than the plain one: taking the italic '
     + 'off again changes the bytes');

  // ---- the placeholder still works, now that a blank block can hold markup
  const blank = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    const css = getComputedStyle(el, '::before').content;
    return { html: el.innerHTML, blank: el.classList.contains('is-blank'), css };
  });
  ok(blank.blank && /add a headline/.test(blank.css),
     `an emptied block shows its placeholder even when the browser leaves a <br> behind `
     + `-> "${blank.html}", ${blank.css}`);

  // ---- Enter still belongs to the body alone
  const enter = await page.evaluate(async () => {
    const out = {};
    for (const id of ['edHeadline', 'edQuote']) {
      const el = document.getElementById(id);
      if (el.hidden) continue;
      el.focus();
      const r = document.createRange();
      r.selectNodeContents(el); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await new Promise((r2) => setTimeout(r2, 120));
      out[id] = el.innerHTML;
    }
    return out;
  });
  ok(!Object.values(enter).some((h) => /<div|<br/.test(h)),
     'Enter is still refused outside the body, so no block but that one can hold a paragraph');

  // ---- and a card nobody has emphasised carries no flags at all
  await page.evaluate(() => window.__card.setState(window.__card.blankDoc('headline')));
  await wait(500);
  const clean = await page.evaluate(() => {
    const l = window.__card.layout();
    return { flags: l.blocks.filter((b) => b.flags).length,
             weights: l.blocks.map((b) => b.st.weight).join(','),
             sizes: l.blocks.map((b) => b.size).join(',') };
  });
  ok(clean.flags === 0,
     `a card with no emphasis hands the canvas no flags, which is what keeps every existing `
     + `card on its old path -> ${clean.flags} blocks flagged`);
  ok(clean.weights === '900,900,500',
     `and the default faces are untouched -> weights ${clean.weights}, sizes ${clean.sizes}`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
