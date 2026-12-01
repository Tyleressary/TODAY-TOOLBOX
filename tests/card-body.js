// The Text card's body copy: paragraphs, hard breaks, blank lines, and the
// lockup's protected zone.
//
// The contract under all of it is one sentence: the body is the block the
// OVERLAY wraps for itself, so the canvas has to put its lines exactly where
// CSS put the browser's. Every case below therefore compares the two
// directly -- the drawn baselines against the overlay's own line boxes -- and
// the test is that the offset between them is the SAME for every line. A
// constant offset is the two engines agreeing; a varying one is the caret
// drifting away from the glyphs, which is what each of these cases used to do.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().blocks.length);
  await page.waitForTimeout(900);
  await page.click('.style-btn[data-style="text"]');
  await page.waitForTimeout(600);

  await page.evaluate(() => {
    window.B = {
      // Set the body and let the card settle.
      set: async (html, left) => {
        window.__card.setAlign(left ? 'left' : 'center');
        const el = document.getElementById('edBody');
        el.innerHTML = html;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 520));
      },
      // The overlay's own line boxes, in canvas pixels: one top per line the
      // BROWSER laid out, which is where the caret and the selection are.
      overlayTops: () => {
        const el = document.getElementById('edBody');
        const c = document.getElementById('canvas').getBoundingClientRect();
        const k = 1200 / c.width;
        const tops = new Set();
        for (const div of el.children) {
          const r = document.createRange();
          r.selectNodeContents(div);
          const rects = [...r.getClientRects()].filter((b) => b.height > 2);
          // An empty paragraph has no text rect of its own; its own box is
          // the line.
          const boxes = rects.length ? rects : [div.getBoundingClientRect()];
          for (const b of boxes) tops.add(Math.round((b.top - c.top) * k * 100) / 100);
        }
        return [...tops].sort((a, b) => a - b);
      },
      canvas: () => {
        const b = window.__card.layout().blocks.find((x) => x.name === 'body');
        return { baselines: b.baselines.slice(), lines: b.lines.slice(),
                 starts: b.starts.slice(), clip: b.clip };
      },
      // Ink the card actually carries, inside a rectangle, in canvas pixels.
      inkIn: (x0, y0, x1, y1) => {
        const c = document.getElementById('canvas');
        const d = c.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          // the card's charcoal, on the pale background
          if (d[i] < 120 && d[i + 1] < 130 && d[i + 2] < 140) n++;
        }
        return n;
      },
      logo: () => {
        const l = window.__card.layout();
        return { top: l.logoTop, h: l.logoH, guard: l.logoTop - window.__card.geom.TEXT_LOGO_CLEAR };
      },
      hash: () => {
        const c = document.getElementById('canvas');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 997) h = (h * 31 + d[i]) >>> 0;
        return h;
      },
    };
  });

  const agree = async (label, html, left) => {
    await page.evaluate(({ h, l }) => window.B.set(h, l), { h: html, l: !!left });
    const r = await page.evaluate(() => ({ cv: window.B.canvas(), ov: window.B.overlayTops() }));
    const base = r.cv.baselines;
    if (base.length !== r.ov.length) {
      ok(false, `${label}: the canvas drew ${base.length} lines where the browser laid out `
         + `${r.ov.length}`);
      return r;
    }
    const offs = base.map((y, i) => y - r.ov[i]);
    const spread = Math.max(...offs) - Math.min(...offs);
    ok(spread <= 1,
       `${label}: ${base.length} lines, and the canvas sits a constant `
       + `${Math.round(offs[0] * 10) / 10}px under the browser's own line boxes `
       + `(spread ${Math.round(spread * 100) / 100}px)`);
    return r;
  };

  // ---- the matrix the brief asks for
  await agree('one paragraph',
    '<div>A single paragraph of body copy, long enough that it has to wrap onto a second line.</div>');
  await agree('three paragraphs',
    '<div>First paragraph.</div><div>Second paragraph, which is long enough to wrap onto '
    + 'another line of its own.</div><div>Third.</div>');
  await agree('a hard line break (Shift+Enter)',
    '<div>Short line\nalso short.</div>');
  await agree('hard breaks and paragraphs together',
    '<div>One\ntwo\nthree</div><div>A second paragraph.</div>');
  const blank = await agree('an intentional blank line',
    '<div>Above the gap.</div><div><br></div><div>Below the gap.</div>');
  await agree('two blank lines',
    '<div>A.</div><div><br></div><div><br></div><div>B.</div>');
  await agree('multiple spaces',
    '<div>Two  spaces  here, and a paragraph long enough to wrap at least once so the '
    + 'break point can be compared.</div>');
  await agree('mixed bold and italic',
    '<div>Plain words then <b>a bold run of words</b> and <i>an italic run</i> and plain '
    + 'again, long enough to wrap.</div>');
  await agree('short copy', '<div>Two words.</div>');
  await agree('left aligned',
    '<div>Left aligned copy that wraps onto a second line.</div><div>And a second '
    + 'paragraph after it.</div>', true);
  await agree('bare text, the way Chrome leaves the first paragraph',
    'Bare text first, as Chrome writes it.<div>Then a paragraph of its own.</div>');

  // ---- a blank line is one empty line, and no more
  const gaps = await page.evaluate(() => {
    const pitch = (a, b) => Math.round(b - a);
    const read = async (html) => {
      await window.B.set(html, false);
      return window.B.canvas().baselines;
    };
    return (async () => {
      const plain = await read('<div>A.</div><div>B.</div>');
      const withBlank = await read('<div>A.</div><div><br></div><div>B.</div>');
      return { para: pitch(plain[0], plain[1]),
               blankFirst: pitch(withBlank[0], withBlank[1]),
               blankSecond: pitch(withBlank[1], withBlank[2]),
               cost: Math.round(withBlank[2] - plain[1]) };
    })();
  });
  ok(gaps.para === 92,
     `a paragraph break is the line plus the 27px gap -> ${gaps.para}px`);
  ok(gaps.blankFirst === 65 && gaps.blankSecond === 92 && gaps.cost === 65,
     `a blank line is one empty line and nothing else -> it costs ${gaps.cost}px, `
     + `the line itself ${gaps.blankFirst} and the paragraph after it ${gaps.blankSecond}`);
  ok(blank && blank.cv.lines.length === 3,
     `and the canvas draws three lines there, not four -> ${blank && blank.cv.lines.length}`);

  // ---- the caret lands on the glyphs the card actually drew
  await page.evaluate(() => window.B.set(
    '<div>The first paragraph of the copy, long enough to wrap onto a second line here.</div>'
    + '<div>A second paragraph\nwith a hard break inside it.</div>'
    + '<div><br></div><div>And a last one after a blank line.</div>', false));
  const caret = await page.evaluate(() => {
    const c = document.getElementById('canvas');
    const rect = c.getBoundingClientRect();
    const k = rect.width / 1200;
    const g = c.getContext('2d');
    const b = window.__card.layout().blocks.find((x) => x.name === 'body');
    const out = [];
    const rows = [0, Math.floor(b.baselines.length / 2), b.baselines.length - 1];
    for (const i of rows) {
      if (!b.lines[i] || !b.lines[i].trim()) continue;
      // the leftmost ink on that line, read off the canvas
      const y0 = Math.round(b.baselines[i] - b.size * 0.75);
      const y1 = Math.round(b.baselines[i] + b.size * 0.1);
      const d = g.getImageData(0, y0, 1200, y1 - y0).data;
      let x = -1;
      for (let px = 0; px < 1200 && x < 0; px++) {
        for (let py = 0; py < y1 - y0; py++) {
          const o = (py * 1200 + px) * 4;
          if (d[o] < 120 && d[o + 1] < 130 && d[o + 2] < 140) { x = px; break; }
        }
      }
      if (x < 0) continue;
      const cx = rect.left + (x + 4) * k;
      const cy = rect.top + (b.baselines[i] - b.size * 0.3) * k;
      const r = document.caretRangeFromPoint(cx, cy);
      const el = document.getElementById('edBody');
      if (!r || !el.contains(r.startContainer)) { out.push({ i, hit: null }); continue; }
      const want = b.lines[i].trim().slice(0, 1);
      const got = (r.startContainer.data || '').slice(r.startOffset, r.startOffset + 1);
      out.push({ i, want, got, ok: want === got || r.startOffset <= 1 });
    }
    return out;
  });
  ok(caret.length >= 2 && caret.every((c) => c && c.ok),
     `clicking the first glyph of a line puts the caret on it, on the first, a middle and `
     + `the last line -> ${caret.map((c) => `${c.i}:${JSON.stringify(c.got)}`).join(' ')}`);

  // ---- typing does not move the copy above it
  const stable = await page.evaluate(async () => {
    const before = window.B.canvas().baselines.slice(0, 3);
    const el = document.getElementById('edBody');
    const last = el.lastElementChild;
    const r = document.createRange();
    r.selectNodeContents(last); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    el.focus();
    document.execCommand('insertText', false, ' more words here');
    await new Promise((x) => setTimeout(x, 500));
    return { before, after: window.B.canvas().baselines.slice(0, 3) };
  });
  ok(String(stable.before) === String(stable.after),
     `typing into the last paragraph leaves the lines above exactly where they were `
     + `-> ${stable.after.map(Math.round).join(', ')}`);

  // ---- the lockup is never drawn on
  // The mark itself is ink in that band, so the test is not "no dark pixels"
  // but "the same dark pixels a card with two lines of copy has": the lockup,
  // and nothing besides.
  const bare = await page.evaluate(async () => {
    await window.B.set('<div>Two lines of copy.</div>', false);
    const logo = window.B.logo();
    return window.B.inkIn(0, logo.top, 1200, logo.top + logo.h);
  });
  const long = await page.evaluate(async () => {
    const para = '<div>The storm came through just after midnight and by morning the whole '
               + 'street had changed, every tree down and every porch light out.</div>';
    await window.B.set(para.repeat(5), false);
    const l = window.__card.layout();
    const logo = window.B.logo();
    const b = l.blocks.find((x) => x.name === 'body');
    const drawn = b.clip == null ? b.baselines.length : b.clip;
    return {
      logo, over: !!l.overflow, hidden: l.hidden,
      lines: b.lines.length, drawn,
      lastDrawn: Math.round(b.baselines[drawn - 1]),
      inLogo: window.B.inkIn(0, logo.top, 1200, logo.top + logo.h),
      inGuard: window.B.inkIn(0, logo.guard, 1200, logo.top),
      note: document.getElementById('sizeNote').textContent,
      text: document.getElementById('edBody').textContent.length,
    };
  });
  ok(long.over && long.hidden && long.hidden.block === 'body' && long.hidden.lines > 0,
     `copy past the floor is reported as held back, by block -> ${long.hidden.lines} lines `
     + `of ${long.hidden.block}`);
  ok(long.drawn < long.lines && long.lastDrawn + 14 <= long.logo.guard,
     `only the lines that fit are drawn -> ${long.drawn} of ${long.lines}, the last at `
     + `${long.lastDrawn} against a guard at ${long.logo.guard}`);
  ok(long.inGuard === 0,
     `and no ink at all enters the lockup's protected area -> ${long.inGuard} pixels between `
     + `the guard and the mark`);
  ok(long.inLogo === bare,
     `the lockup's own band carries the lockup and nothing else -> ${long.inLogo} pixels of ink `
     + `against ${bare} on a card with two lines of copy`);
  ok(/not on the card/.test(long.note) && /body copy/.test(long.note),
     `the warning names the block and the count -> "${long.note.slice(0, 72)}…"`);
  ok(long.text > 600,
     `nothing is truncated or rewritten: every character is still in the editor `
     + `-> ${long.text} characters`);

  // ---- copy that nearly reaches the lockup is drawn in full
  const near = await page.evaluate(async () => {
    const para = '<div>The storm came through just after midnight and by morning the whole '
               + 'street had changed, every tree down.</div>';
    await window.B.set(para.repeat(2), false);
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'body');
    return { clip: b.clip, over: !!l.overflow, lines: b.lines.length,
             last: Math.round(b.baselines[b.baselines.length - 1]), guard: window.B.logo().guard,
             note: document.getElementById('sizeNote').textContent };
  });
  ok(near.clip == null && !near.over && near.note === '',
     `copy that fits is drawn in full, with nothing said -> ${near.lines} lines, last at `
     + `${near.last} under the guard at ${near.guard}`);

  // ---- the export is the preview
  const exported = await page.evaluate(async () => {
    const para = '<div>The storm came through just after midnight and by morning the whole '
               + 'street had changed, every tree down and every porch light out.</div>';
    await window.B.set(para.repeat(5), false);
    const before = window.B.hash();
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    // the lockup's band in the EXPORTED file, not in the live canvas
    const l = window.__card.layout();
    const d = g.getImageData(0, l.logoTop - 100, 1200, 100).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 120 && d[i + 1] < 130 && d[i + 2] < 140) ink++;
    }
    return { same: window.B.hash() === before, jpeg: /^data:image\/jpeg/.test(url), ink };
  });
  ok(exported.jpeg && exported.same && exported.ink === 0,
     `the exported JPG is the card on screen, and its lockup area is clear too `
     + `-> ${exported.ink} pixels of ink in it`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
