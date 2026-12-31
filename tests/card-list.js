// The Text card's four list formats: Bullets, Numbers, Checkboxes and the
// Plain text the body has always been.
//
// The geometry asserted here was measured off the supplied bullet reference,
// which is 1200x1500 and so in canvas pixels: the disc inks x 111-120 with
// its centre 13px above a baseline at 499, the item text pens at ~150, and
// the longest line inks to 1062 — a measure of 910-955, i.e. a right edge on
// the card's own 1100. Divided by that mock's 45px body those are the em
// factors the card ships: gutter 1.111, inset 0.244, disc 0.222, rise 0.289.
//
// Two of them carry the weight of the whole feature and are checked as
// behaviour rather than as numbers: a wrapped line starts where its item's
// first letter does, and the caret still lands on the glyphs once the
// measure has narrowed.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;

// The reference's own six items, so the composition under test is the one
// that was supplied rather than one invented here.
const ITEMS = [
  'Strong layouts use clarity, balance, and consistency to guide the viewer through the content.',
  'Use clean typography to create a polished and readable layout.',
  'Keep spacing consistent to make designs feel balanced and organized.',
  'Use white space to improve readability and reduce clutter.',
  'Create hierarchy with font size, weight, and placement.',
  'Test your layouts across devices for a more flexible design.',
];

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  const seed = (html, style) => page.evaluate(([h, s]) => {
    const el = document.getElementById('edBody');
    el.innerHTML = h;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    window.__card.setListStyle(s);
  }, [html, style]);
  const items = (list) => list.map((t) => `<div>${t}</div>`).join('');
  const paras = () => page.evaluate(() =>
    [...document.getElementById('edBody').children].map((d) => d.textContent));
  const caretTo = (child, offset) => page.evaluate(([c, o]) => {
    const el = document.getElementById('edBody');
    el.focus();
    const r = document.createRange();
    const node = el.children[c].firstChild;
    if (node && o != null) r.setStart(node, o);
    else { r.selectNodeContents(el.children[c]); r.collapse(false); }
    r.collapse(true);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }, [child, offset]);

  // ---- the toolbar
  const tool = await page.evaluate(() => {
    const g = document.querySelector('.ctl-list');
    const sel = document.getElementById('listSelect');
    // The panel is hidden, not the group: a child of a hidden element
    // still computes its own display, so ask whether it is laid out at all.
    return { onHeadline: g.offsetParent !== null,
             label: g.querySelector('.control-label').textContent.trim(),
             options: [...sel.options].map((o) => o.value + ':' + o.textContent.trim()),
             value: sel.value };
  });
  ok(!tool.onHeadline, 'the list control is a text card’s and is not on a headline card');

  await page.evaluate(() => window.__carousel.setStyle('text'));
  await page.waitForTimeout(700);

  // BOTH GROUPS ARE ON THE INSPECTOR'S TEXT TAB, so it is opened before the
  // geometry is read: the panel draws one tab at a time now, and "a row of
  // its own under Show" is still true -- within that tab, which is where
  // both controls live.
  await page.evaluate(() => (window.__inspector
    ? window.__inspector.reveal('.ctl-list') : null));
  await page.waitForTimeout(200);
  const onText = await page.evaluate(() => {
    const g = document.querySelector('.ctl-list');
    const r = g.getBoundingClientRect();
    const show = document.querySelector('.ctl-text-show').getBoundingClientRect();
    return { shown: g.offsetParent !== null,
             w: Math.round(r.width), below: r.top >= show.bottom - 1,
             groups: [...document.querySelectorAll('.card-tools .control-group')]
               .filter((x) => getComputedStyle(x).display !== 'none').length };
  });
  // THE LABEL ON SCREEN IS "Text style" while every identifier behind it --
  // `listSelect`, `ctl-list`, `listStyle`, `LIST_STYLES` -- still says list,
  // which is this repository's standing rule and not a mismatch to tidy.
  ok(onText.shown && tool.label === 'Text style',
     `and is on a text card, labelled "${tool.label}"`);
  ok(tool.options.join(' ') === 'plain:Plain text bullet:Bullets number:Numbers check:Checkboxes'
     && tool.value === 'plain',
     'offering the four formats, Plain text as it has always been');
  ok(onText.below && onText.w >= 150,
     `in a row of its own under Show, ${onText.w}px wide`);

  // ---- the reference's composition
  await seed(items(ITEMS), 'bullet');
  await page.waitForTimeout(250);

  const geom = await page.evaluate(() => {
    const G = window.__card.listGeom;
    const l = window.__card.layout();
    const rows = window.__card.listRows();
    const el = document.getElementById('edBody');
    return { G, indent: window.__card.listIndent(), size: l.bodySize,
             rows: rows.map((r) => ({ kind: r.kind, x: r.x, cy: r.cy, baseline: r.baseline })),
             overlayLeft: parseFloat(el.style.left), overlayW: parseFloat(el.style.width),
             boxLeft: window.__card.geom.BOX_LEFT, boxW: window.__card.geom.BOX_W,
             starts: l.bodyStarts, lines: l.bodyLines.length };
  });
  const s = geom.size;
  ok(geom.rows.length === 6, `six items, six markers -> ${geom.rows.length}`);
  ok(near(geom.indent, geom.G.LIST_GUTTER * s, 0.01),
     `the marker column is the reference's gutter -> ${geom.indent.toFixed(1)} at ${s}px`);
  ok(near(geom.rows[0].x, geom.boxLeft + geom.G.MARK_INSET * s, 0.01)
     && geom.rows.every((r) => r.x === geom.rows[0].x),
     `every disc inks at the same x, ${Math.round(geom.rows[0].x)}, inside the card's own margin`);
  ok(near(geom.rows[0].baseline - geom.rows[0].cy, geom.G.MARK_RISE * s, 0.01),
     'and sits the measured height above its line’s baseline');
  ok(near(geom.overlayLeft, geom.boxLeft + geom.indent, 0.01)
     && near(geom.overlayW, geom.boxW - geom.indent, 0.01),
     `the copy is indented by exactly that column -> text at ${Math.round(geom.overlayLeft)}, `
     + `measure ${Math.round(geom.overlayW)}`);

  // Wrapped text aligns with the first letter of the item, not under the
  // marker. Read off the CANVAS: the ink left of an item's first line and of
  // the line under it, with the marker column excluded from the scan.
  const wrapped = await page.evaluate(() => {
    const l = window.__card.layout();
    const ctx = document.getElementById('canvas').getContext('2d');
    const d = ctx.getImageData(0, 0, 1200, 1500).data;
    const dark = (x, y) => {
      const i = (y * 1200 + x) * 4;
      return (d[i] + d[i + 1] + d[i + 2]) / 3 < 160;
    };
    const inkLeft = (baseline) => {
      for (let x = 140; x < 600; x++) {
        for (let y = Math.round(baseline) - Math.round(l.bodySize * 0.6);
             y <= Math.round(baseline); y++) if (dark(x, y)) return x;
      }
      return null;
    };
    return { first: inkLeft(l.bodyBaselines[0]), second: inkLeft(l.bodyBaselines[1]),
             third: inkLeft(l.bodyBaselines[2]) };
  });
  ok(wrapped.first !== null && near(wrapped.second, wrapped.first, 4)
     && near(wrapped.third, wrapped.first, 4),
     `a wrapped line starts where the item's first letter does -> ${wrapped.first}, `
     + `${wrapped.second}, ${wrapped.third}`);

  // ---- the caret, at every style
  const caret = await page.evaluate(() => {
    const out = {};
    for (const style of ['plain', 'bullet', 'number', 'check']) {
      window.__card.setListStyle(style);
      const l = window.__card.layout();
      const el = document.getElementById('edBody');
      const cv = document.getElementById('canvas');
      const box = cv.getBoundingClientRect();
      const text = window.__card.blockText(el);
      const left = parseFloat(el.style.left);
      let idx = 0;
      let worst = 0;
      l.bodyLines.slice(0, 6).forEach((ln, i) => {
        const at = text.indexOf(ln, idx);
        if (at < 0 || !ln) return;
        idx = at + ln.length;
        const cx = box.left + (left + 6) * box.width / 1200;
        const cy = box.top + (l.bodyBaselines[i] - l.bodySize * 0.2) * box.height / 1500;
        const rg = document.caretRangeFromPoint(cx, cy);
        if (!rg) { worst = 99; return; }
        const probe = document.createRange();
        probe.selectNodeContents(el);
        probe.setEnd(rg.startContainer, rg.startOffset);
        // blockText() joins paragraphs with a newline and the DOM carries
        // none, so each boundary crossed is one character of difference
        // that is the measurement's, not the layout's.
        const crossed = l.bodyStarts.slice(0, i + 1).filter(Boolean).length - 1;
        worst = Math.max(worst, Math.abs(probe.toString().length - (at - crossed)));
      });
      out[style] = worst;
    }
    return out;
  });
  ok(Object.values(caret).every((v) => v <= 1),
     'the caret still lands on the glyphs at every style -> worst offset '
     + JSON.stringify(caret));

  // ---- numbering
  await seed(items(['One', 'Two', 'Three']), 'number');
  await page.waitForTimeout(200);
  const nums = () => page.evaluate(() => window.__card.listRows().map((r) => r.text));
  ok((await nums()).join(' ') === '1. 2. 3.', 'numbers run in order');

  await caretTo(0, null);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Added');
  ok((await paras()).join('|') === 'One|Added|Two|Three',
     `Enter starts the next item -> ${(await paras()).join(' / ')}`);
  ok((await nums()).join(' ') === '1. 2. 3. 4.', 'and they renumber on their own');

  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('a line');
  ok((await paras()).length === 4 && (await nums()).join(' ') === '1. 2. 3. 4.',
     'Shift+Enter breaks the line inside the item and adds no number');

  await caretTo(0, 1);
  await page.keyboard.press('Alt+ArrowDown');
  const moved = await paras();
  ok(moved[0].startsWith('Added') && moved[1] === 'One',
     `Alt+Down moves the item -> ${moved.map((t) => t.split('\n')[0]).join(' / ')}`);
  ok((await nums()).join(' ') === '1. 2. 3. 4.', 'and the numbering follows the new order');
  await page.keyboard.press('Alt+ArrowUp');
  ok((await paras())[1].startsWith('Added'), 'Alt+Up puts it back');

  // Deleting an item renumbers too, and Enter cannot make an empty one.
  await page.evaluate(() => {
    const el = document.getElementById('edBody');
    el.children[1].remove();
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(150);
  ok((await nums()).join(' ') === '1. 2. 3.', 'deleting an item renumbers the rest');

  await caretTo(0, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  ok((await paras()).length === 3,
     'Enter at an item’s start makes no empty item, however often it is pressed');

  // The widest marker drives the column, so two digits do not crowd the
  // text. Nine items against ten, which both set at the same size, so the
  // only thing that moves is the marker.
  const wide = await page.evaluate(() => {
    const el = document.getElementById('edBody');
    const lay = (n) => {
      el.innerHTML = Array.from({ length: n }, (x, i) => `<div>Item ${i + 1}</div>`).join('');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const rows = window.__card.listRows();
      return { indent: window.__card.listIndent(), size: window.__card.layout().bodySize,
               last: rows.length ? rows[rows.length - 1].text : null,
               sameX: rows.every((r) => r.x === rows[0].x) };
    };
    return { nine: lay(9), ten: lay(10) };
  });
  ok(wide.ten.last === '10.' && wide.ten.sameX && wide.nine.sameX,
     'every number inks at the same x, one digit or two');
  ok(wide.nine.size === wide.ten.size && wide.ten.indent > wide.nine.indent,
     `and the column widens for the longer one rather than crowding the text -> `
     + `${wide.nine.indent.toFixed(1)} to ${wide.ten.indent.toFixed(1)} at ${wide.ten.size}px`);

  // ---- checkboxes
  await seed(items(['Buy milk', 'Walk the dog', 'Call the desk']), 'check');
  await page.waitForTimeout(250);
  const boxes = await page.evaluate(() => {
    const g = document.querySelector('.check-layer');
    const el = document.getElementById('edBody');
    return { hits: g.children.length,
             insideGutter: [...g.children].every((r) =>
               +r.getAttribute('x') + +r.getAttribute('width') <= parseFloat(el.style.left) + 0.5),
             checked: window.__card.listChecks() };
  });
  ok(boxes.hits === 3 && boxes.insideGutter,
     'each checkbox has a hit target of its own, in the gutter and clear of the copy');
  ok(boxes.checked.every((c) => !c), 'and every item starts empty');

  await page.evaluate(() => document.querySelector('.check-layer').children[1]
    .dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(200);
  const ticked = await page.evaluate(() => ({
    checks: window.__card.listChecks(),
    rows: window.__card.listRows().map((r) => !!r.checked),
    html: document.getElementById('edBody').innerHTML,
  }));
  ok(ticked.checks.join() === 'false,true,false' && ticked.rows.join() === 'false,true,false',
     'clicking one ticks that item and no other');
  ok(/data-checked="1"/.test(ticked.html)
     && ticked.html.match(/data-checked/g).length === 1,
     'the state is on the item itself, which is what survives a reorder');

  // A tick is drawn ink, so it shows on the canvas and in the export alike.
  const drawn = await page.evaluate(() => {
    const l = window.__card.layout();
    const rows = window.__card.listRows();
    const ctx = document.getElementById('canvas').getContext('2d');
    const count = (row) => {
      const side = window.__card.listGeom.BOX_SIDE * row.size;
      const d = ctx.getImageData(Math.round(row.x), Math.round(row.cy - side / 2),
                                 Math.round(side), Math.round(side)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 160) n++;
      return n;
    };
    return { empty: count(rows[0]), full: count(rows[1]), size: l.bodySize };
  });
  ok(drawn.empty > 0 && drawn.full > drawn.empty * 1.3,
     `a ticked box carries more ink than an empty one -> ${drawn.full} against ${drawn.empty}`);

  await page.evaluate(() => document.querySelector('.check-layer').children[1]
    .dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(200);
  ok((await page.evaluate(() => window.__card.listChecks())).join() === 'false,false,false',
     'and clicking it again clears it');

  // Reordering carries the state with the item, which is the whole reason
  // it lives in the markup.
  await page.evaluate(() => {
    document.querySelector('.check-layer').children[2]
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await page.waitForTimeout(150);
  await caretTo(2, 1);
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({
    text: [...document.getElementById('edBody').children].map((d) => d.textContent),
    checks: window.__card.listChecks(),
  }));
  ok(after.text[1] === 'Call the desk' && after.checks.join() === 'false,true,false',
     'a ticked item keeps its tick when it is moved');

  // ---- switching formats keeps the words
  const swap = await page.evaluate(() => {
    const read = () => [...document.getElementById('edBody').children].map((d) => d.textContent);
    const before = read();
    const seen = {};
    for (const s of ['bullet', 'number', 'plain', 'check']) {
      window.__card.setListStyle(s);
      seen[s] = read().join('|');
    }
    return { before: before.join('|'), seen, checks: window.__card.listChecks() };
  });
  ok(Object.values(swap.seen).every((t) => t === swap.before),
     'switching formats never touches the words or their order');
  ok(swap.checks.join() === 'false,true,false',
     'and a tick set earlier is still there when checkboxes come back');

  // ---- emphasis inside an item
  const em = await page.evaluate(() => {
    const el = document.getElementById('edBody');
    window.__card.setListStyle('bullet');
    el.focus();
    const r = document.createRange();
    r.setStart(el.children[0].firstChild, 0);
    r.setEnd(el.children[0].firstChild, 3);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    window.__card.emphasise('bold');
    const l = window.__card.layout();
    return { html: el.children[0].innerHTML, flags: !!(l.bodyFlags && l.bodyFlags[0]),
             rows: window.__card.listRows().length };
  });
  ok(/<b>Buy<\/b>/.test(em.html) && em.flags,
     `Bold works inside an item -> ${em.html}`);
  ok(em.rows === 3, 'and the markers are untouched by it');

  // ---- plain is the body the card has always had
  const plain = await page.evaluate(() => {
    window.__card.setListStyle('plain');
    const el = document.getElementById('edBody');
    const l = window.__card.layout();
    return { indent: window.__card.listIndent(), rows: window.__card.listRows().length,
             left: parseFloat(el.style.left), width: parseFloat(el.style.width),
             boxLeft: window.__card.geom.BOX_LEFT, boxW: window.__card.geom.BOX_W,
             lines: l.bodyLines.length, hits: document.querySelectorAll('.check-hit').length };
  });
  ok(plain.indent === 0 && plain.rows === 0 && plain.hits === 0,
     'Plain text draws no marker, reserves no column and leaves no hit target');
  ok(plain.left === plain.boxLeft && plain.width === plain.boxW,
     `the copy sits in the card's own box again -> ${plain.left}, ${plain.width}`);

  // ---- alignment
  const align = await page.evaluate(() => {
    window.__card.setAlign('center');
    const before = window.__card.align.h;
    window.__card.setListStyle('bullet');
    const after = window.__card.align.h;
    const btn = [...document.querySelectorAll('#alignX button')]
      .find((b) => b.classList.contains('active'));
    return { before, after, button: btn && btn.dataset.v };
  });
  ok(align.before === 'center' && align.after === 'left' && align.button === 'left',
     'choosing a list puts the card on Left, visibly, in the control the writer knows');

  // ---- the long list. The card's existing rules, which a list does not
  // change: the type steps down to its approved floor and no further, an
  // EDIT that would cross the floor above the lockup is refused outright,
  // and a card LOADED with more copy than fits is clipped and says so.
  const grow = await page.evaluate(() => {
    const el = document.getElementById('edBody');
    // One line each, so the item count is the only thing that grows. Ten
    // of them still set at the panel's 65; past that the sweep steps down,
    // and past the floor the edit is refused instead -- the case below.
    const sizes = [];
    for (const n of [6, 11, 12]) {
      el.innerHTML = Array.from({ length: n }, (x, i) => `<div>Item ${i + 1}</div>`).join('');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      sizes.push([n, window.__card.layout().bodySize]);
    }
    return { sizes, min: window.__card.styles.BODY.min, max: window.__card.styles.BODY.size };
  });
  ok(grow.sizes[0][1] === grow.max && grow.sizes[0][1] > grow.sizes[1][1]
     && grow.sizes[1][1] > grow.sizes[2][1] && grow.sizes[2][1] >= grow.min,
     `a growing list keeps the approved size while it fits and then steps down, never `
     + `below the floor -> ` + grow.sizes.map(([n, z]) => `${n} items at ${z}px`).join(', '));

  const refused = await page.evaluate(() => {
    const el = document.getElementById('edBody');
    const item = (i) => `<div>Item ${i}, which carries enough copy to take a whole line of it</div>`;
    const before = el.innerHTML;
    el.innerHTML = Array.from({ length: 40 }, (x, i) => item(i + 1)).join('');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const note = document.getElementById('sizeNote');
    return { restored: el.innerHTML === before, note: (note.textContent || '').trim() };
  });
  ok(refused.restored && /shorten/i.test(refused.note),
     `an edit that will not fit is refused and the card is unchanged -> "${refused.note}"`);

  const loaded = await page.evaluate(() => {
    const st = window.__card.getState();
    st.text.body = Array.from({ length: 40 },
      (x, i) => `<div>Item ${i + 1}, which carries enough copy to take a whole line of it</div>`)
      .join('');
    window.__card.setState(st);
    const l = window.__card.layout();
    const rows = window.__card.listRows();
    return { size: l.bodySize, min: window.__card.styles.BODY.min, hidden: l.hidden,
             lowest: rows.length ? Math.max(...rows.map((r) => r.cy)) : 0,
             logoTop: l.logoTop, lines: l.bodyLines.length, drawn: rows.length };
  });
  ok(loaded.size === loaded.min && loaded.hidden && loaded.hidden.lines > 0,
     `a card loaded with more than fits is set at the floor and reports what is held `
     + `back -> ${loaded.size}px, ${loaded.hidden && loaded.hidden.lines} lines`);
  ok(loaded.lowest < loaded.logoTop && loaded.drawn < loaded.lines / 2,
     'and no marker is drawn beside a line the card did not draw');

  // ---- saving and reopening
  const trip = await page.evaluate(() => {
    const el = document.getElementById('edBody');
    el.innerHTML = '<div>Alpha</div><div data-checked="1">Beta</div><div>Gamma</div>';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    window.__card.setListStyle('check');
    const saved = window.__card.getState();
    window.__card.setState(window.__card.blankDoc('text'));
    const between = [window.__card.listStyle(), window.__card.listRows().length];
    window.__card.setState(saved);
    return { saved: saved.listStyle, between,
             style: window.__card.listStyle(), checks: window.__card.listChecks(),
             text: [...el.children].map((d) => d.textContent).join('|') };
  });
  ok(trip.saved === 'check' && trip.between[0] === 'plain',
     'the format is part of the card, so a new one starts on Plain text');
  ok(trip.style === 'check' && trip.checks.join() === 'false,true,false'
     && trip.text === 'Alpha|Beta|Gamma',
     'and reopening the card brings back the format, the words and each tick');

  // ---- the export is the preview
  const parity = await page.evaluate(async () => {
    const cv = document.getElementById('canvas');
    const url = cv.toDataURL('image/jpeg', 1);
    const img = new Image();
    await new Promise((res) => { img.onload = res; img.src = url; });
    const off = document.createElement('canvas');
    off.width = 1200;
    off.height = 1500;
    off.getContext('2d').drawImage(img, 0, 0);
    const row = window.__card.listRows()[0];
    const side = Math.round(window.__card.listGeom.BOX_SIDE * row.size) + 20;
    const x = Math.round(row.x) - 10;
    const y = Math.round(row.cy - side / 2);
    const a = cv.getContext('2d').getImageData(x, y, side, side).data;
    const b = off.getContext('2d').getImageData(x, y, side, side).data;
    let worst = 0;
    let ink = 0;
    for (let i = 0; i < a.length; i += 4) {
      worst = Math.max(worst, Math.abs(a[i] - b[i]));
      if (a[i] < 160) ink++;
    }
    return { worst, ink };
  });
  ok(parity.ink > 0 && parity.worst <= 8,
     `the marker in the exported file is the one on screen -> worst sample ${parity.worst} `
     + 'levels apart');

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
