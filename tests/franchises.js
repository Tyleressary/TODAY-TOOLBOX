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
    names: window.__brand.styles.map((s) => s.name),
    style: window.__card.cardStyle(),
  }));
  ok(boot.brand === 'franchises' && boot.store === 'franchises',
     `its own workspace and its own drawer -> ${boot.brand} / ${boot.store}`);
  // TWO CARD TYPES now, and the order matters as much as the membership:
  // the workspace opens on `styles[0]`, so Title first is what puts a Title
  // card on screen rather than the engine's own default.
  ok(boot.styles.join() === 'commercial,cbquote,cbdiscussion',
     `Title and Quote are the styles it offers -> ${boot.styles.join(', ')}`);
  ok(boot.names.join() === 'Title,Quote,Discussion',
     `named Title and Quote on the rail -> ${boot.names.join(', ')}`);

  // FRANCHISES ARE A GROUPING, and the flat `styles` list stays what the
  // engine reads. The two have to agree or a card type would be offered that
  // `setState()` refuses, so the suite checks rather than assumes.
  const fr = await page.evaluate(() => ({
    keys: (window.__brand.franchises || []).map((f) => f.key),
    flat: (window.__brand.franchises || []).reduce((a, f) => a.concat(f.styles.map((s) => s.key)), []),
    styles: window.__brand.styles.map((s) => s.key),
  }));
  ok(fr.keys.join() === 'our-1-question',
     `one franchise so far -> ${fr.keys.join(', ')}`);
  ok(fr.flat.join() === fr.styles.join(),
     `and its card types are exactly the workspace's styles -> ${fr.flat.join(', ')}`);

  // IT OPENS ON ONE, without being told. The engine's own default is the
  // headline card, so a workspace that does not offer one would otherwise
  // show the Commercial Break panel over a headline card -- which is what it
  // did until this was looked at on screen.
  ok(boot.style === 'commercial',
     `and a commercial card is what it OPENS on -> ${boot.style}`);
  // THE DROPDOWNS REPLACED THE LEFT COLUMN'S TILES on this workspace, and
  // only on this one: a flat row of tiles cannot say which card type belongs
  // to which franchise, and Commercial Break is the only workspace that will
  // hold more than one.
  const picker = await page.evaluate(() => {
    const row = document.getElementById('franchiseRow');
    return {
      franchiseSelect: !!document.getElementById('franchiseSelect'),
      grouped: (window.__brand.franchises || []).map((f) => f.key),
      types: [...document.querySelectorAll('#cardTypeSelect option')].map((o) => o.textContent),
      on: document.getElementById('cardTypeSelect').value,
      fields: row.querySelectorAll('.franchise-field').length,
      rowH: Math.round(row.getBoundingClientRect().height),
      fieldH: Math.round(row.querySelector('.franchise-field').getBoundingClientRect().height),
      tiles: document.querySelectorAll('#styleBar .style-btn').length,
      column: !!document.querySelector('.rail-col'),
    };
  });
  ok(picker.types.join() === 'Title,Quote,Discussion',
     `the card-type dropdown carries the franchise's types -> ${picker.types.join()}`);
  // THE FRANCHISE SELECT IS NOT BUILT WHILE THERE IS ONE FRANCHISE, by
  // request: "Our 1 Question" is the only Commercial Break franchise, so the
  // control had one answer, and a control with one answer can only make the
  // card wrong -- the rule Align already follows on the meme card and the
  // style bar follows for a style with no layout. The ROW is still the row,
  // and its one field is its whole height, which is what says no empty space
  // was left where the other one stood.
  ok(!picker.franchiseSelect && picker.fields === 1 && picker.rowH === picker.fieldH,
     `and no control for the only franchise there is -> ${picker.fields} field,`
     + ` row ${picker.rowH} = field ${picker.fieldH}`);
  // THE ARCHITECTURE IS UNTOUCHED: the record still groups the styles, and
  // `franchiseOf()` is still what decides the list above.
  ok(picker.grouped.join() === 'our-1-question',
     'with the grouping itself still in the brand record');
  ok(picker.on === 'commercial', 'opening on the card the workspace opens on');
  ok(picker.tiles === 0 && !picker.column,
     'and the card-type column is gone from this page');

  // AND IT COMES BACK BY ITSELF WHEN THERE IS A SECOND, which is the half of
  // this that cannot be seen on the shipped page. The brand record is served
  // with a second franchise appended -- `brand.js` runs before `carousel.js`
  // and the rail reads `window.__brand.franchises` at boot, so intercepting
  // the file is the only way to reach the branch without shipping a franchise
  // nobody asked for.
  //
  // The synthetic franchise reuses `cbquote`, because `setState()` validates
  // a style key against the FLAT list and an invented one would be refused.
  // That is why only the CONTROL is asserted here: with two franchises sharing
  // a key, `franchiseOf()` resolves to the first, which is the documented
  // consequence of deriving a card's franchise from its style rather than
  // storing it.
  {
    const ctx2 = await br.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage();
    await p2.route('**/franchises/brand.js*', async (route) => {
      const body = await (await route.fetch()).text();
      await route.fulfill({ status: 200, contentType: 'application/javascript',
        body: `${body}\nwindow.__brand.franchises.push({ key: 'second',`
            + ` name: 'Second Franchise', styles: [{ key: 'cbquote',`
            + ` name: 'Quote', ready: true }] });\n` });
    });
    await p2.goto(FR, { waitUntil: 'networkidle' });
    await p2.waitForFunction(() => window.__card && window.__card.exportURL);
    await p2.waitForTimeout(700);
    const two = await p2.evaluate(() => ({
      fran: [...document.querySelectorAll('#franchiseSelect option')].map((o) => o.textContent),
      types: [...document.querySelectorAll('#cardTypeSelect option')].map((o) => o.textContent),
      fields: document.querySelectorAll('#franchiseRow .franchise-field').length,
    }));
    ok(two.fran.join() === 'Our 1 Question,Second Franchise' && two.fields === 2,
       `a second franchise brings the control back on its own -> ${two.fran.join()}`);
    ok(two.types.join() === 'Title,Quote,Discussion',
       'with the card types still beside it');
    await ctx2.close();
  }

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
  // EACH ONE ON ITS OWN TAB, because the panel shows one tab at a time and a
  // control on another has no box for the pointer to find. That is not a
  // weakening: the fault this check exists for -- a group auto-placed under
  // the shared Emphasis pair, where the pointer found Emphasis instead -- is
  // still exactly what it measures, now asked tab by tab.
  const ids = await page.evaluate(() => {
    const out = ['cbEyebrowToggle', 'cbArrowToggle', 'cbPhotoPick', 'cbColourRow'];
    [...document.querySelectorAll('#cbColourRow button')].forEach((b, i) => {
      b.id = b.id || `cbColourPill${i}`;
      out.push(b.id);
    });
    return out;
  });
  const buried = [];
  for (const id of ids) {
    await reveal(page, '#' + id);
    const hit = await page.evaluate((x) => {
      const el = document.getElementById(x);
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!h && (h === el || el.contains(h) || h.contains(el));
    }, id);
    if (!hit) buried.push(id);
  }
  ok(buried.length === 0,
     `and every control answers the pointer${buried.length ? ' -> buried: ' + buried.join(', ') : ''}`);

  /* ---- THE CARD, AGAINST THE EXAMPLES ---- */

  const l1 = await layout();
  ok(near(await px(20, 20), BLUE, 3) && near(await px(1180, 1480), BLUE, 3),
     `the ground is the brand blue, corner to corner -> rgb(${(await px(20, 20)).join(',')})`);
  // Its ANCHOR is the examples'; its WIDTH follows the longest line it
  // holds, so 860 belongs to the reference's own copy and is asserted in
  // the reference section below rather than against whatever the template
  // happens to say.
  ok(l1.coral.x === 65 && l1.coral.y === 190 && l1.coral.w <= 860,
     `the coral box is where the examples put it -> x${l1.coral.x} w${l1.coral.w} y${l1.coral.y}`);

  // THE TEMPLATE'S OWN COPY, which was leftover test copy -- a misspelled
  // name and a run of TKs -- until the brief replaced it with the three
  // descriptive strings below, verbatim.
  const template = await page.evaluate(() => {
    const t = window.__card.blankDoc('commercial').text;
    return { eyebrow: t.cbEyebrow, title: t.cbTitle, head: t.cbHead };
  });
  ok(template.eyebrow === 'Eyebrow text goes here'
     && template.title === 'First and Last Name'
     && template.head === 'Your headline goes here and can extend up to four lines',
     `a new card starts from the brief's own copy -> ${JSON.stringify(template)}`);
  ok(!/TK{2,}/.test(Object.values(template).join(' ')),
     'and carries no leftover testing copy');
  // 860 is its CEILING, and the reference's own title reaches it. A shorter
  // title gets a narrower box, by the same rule the headline box follows.
  const shortTitle = await page.evaluate(async () => {
    const el = document.getElementById('edCbTitle');
    const was = el.innerHTML;
    el.innerHTML = 'ZOE';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 350));
    const w = window.__card.layout().coralRect.w;
    el.innerHTML = was;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 350));
    return w;
  });
  ok(shortTitle < 860,
     `and it follows a shorter title rather than holding 860 -> ${shortTitle}`);
  ok(near(await px(80, 300), CORAL, 3),
     'and it is drawn in the brand coral');
  // Its WIDTH follows the longest line -- checked below -- so what is
  // asserted here is where it is anchored: the reference's own left edge,
  // and a foot on 1380 that never moves.
  ok(l1.head.x === 261 && l1.head.y + l1.head.h === 1380,
     `the headline box is bottom-anchored on 1380 -> x${l1.head.x} y${l1.head.y} `
     + `h${l1.head.h} w${l1.head.w}`);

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
  // Re-recorded three times, every one of them deliberate: when both boxes
  // were made to fit their own longest line (the reference copy's headline
  // box came to 901 against the fixed 908 it had been drawn at); when the
  // type was aligned by its INK rather than its pen, which moves each line
  // by its own first glyph's bearing, 0 to 6px; and when the template's
  // leftover test copy was replaced with the brief's own descriptive
  // strings; and a FOURTH time when the card was given the TODAY templates'
  // letter and word spacing by request, which is what this pair is.
  // `62de9472d21943e4` / `d8cabae38f37a502` were the fixed-width pair,
  // `fdfdd09a7aca083e` / `d78d2ab596d9bf73` the pen-aligned one,
  // `ef17d37029fa3c40` / `78b6084204a6116b` the one before the copy changed
  // and `7f75c34a58f92c43` / `491847ed0895f064` the one before the spacing
  // did.
  // THE DEFAULT CARD'S COMPOSITION DID NOT MOVE with the spacing, which is
  // what says the change was spacing and nothing else: the headline still
  // sets in the SAME three lines at 88px, the name on one line at 88 and
  // the eyebrow on one at 50. Only the two boxes widened, because each
  // fits its own longest line -- coral 844 to 860, headline 867 to 884.
  ok(hashes.canvas === 'c2fa0c9799848332',
     `the default card's canvas pixels -> ${hashes.canvas}`);
  ok(hashes.file === '275844263992ebdb',
     `and its exported bytes -> ${hashes.file}`);
  /* ---- THE REFERENCE CARD, SET FROM THE REFERENCE'S OWN COPY ---- */

  // The examples' numbers belong to the examples' copy, so it is LOADED
  // here rather than assumed to be the template's. (The TK run is the
  // example's own; it is what makes that headline three lines at 88, and
  // it is no longer what a new card starts from.)
  const REF_COPY = { cbEyebrow: 'Our 1 Question for', cbTitle: 'DAISY EDGAR JONES',
                     cbHead: 'Which Sarah J. Mass Character would you play? TKTKTKTKTK' };
  const setCopy = async (text) => page.evaluate(async (t) => {
    const st = window.__card.getState();
    st.text = { ...st.text, ...t };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 400));
  }, text);
  await setCopy(REF_COPY);

  const refCard = await layout();
  const refHead = await page.evaluate(() => {
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
    return { size: b.size, lines: b.lines };
  });
  // THE CARD NO LONGER REPRODUCES THE EXAMPLES' OWN SETTING, and that is a
  // DECISION rather than drift. It did: this copy set in the examples' three
  // lines at 88 in their 860 box, because the card was built at the face's
  // own spacing, which is what the examples measure. It was then given the
  // TODAY templates' spacing by request -- tracking 0.01 and a 0.210em word
  // space on the title and headline, 0.04/0.240 on the eyebrow -- so that
  // the templates read as one family. Wider lines take one more line here.
  // The assertion is kept rather than deleted, re-pointed at what the card
  // now draws, so the cost of that decision stays visible in the suite.
  ok(refHead.size === 88 && refHead.lines.length === 4,
     `the reference's copy sets at 88px in ${refHead.lines.length} lines at the `
     + `TODAY spacing (it was 3 at the examples' own) -> ${refHead.lines.join(' / ')}`);
  ok(Math.abs(refCard.coral.w - 860) <= 2,
     `and the title still fills the coral box to the examples' own 860 `
     + `-> ${refCard.coral.w}`);

  /* ---- THE EYEBROW IS OPTIONAL, AND THE BOX FOLLOWS IT ---- */

  const withEye = refCard.coral.h;
  await reveal(page, '#cbEyebrowToggle'); await page.click('#cbEyebrowToggle');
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
  await reveal(page, '#cbEyebrowToggle'); await page.click('#cbEyebrowToggle');
  await page.waitForTimeout(300);

  /* ---- THE HEADLINE GROWS UPWARD, AND STOPS AT FOUR LINES ---- */

  // Through setState, which is how a card is LOADED: an edit that overruns
  // the box is refused at the keyboard now, so the two questions have to be
  // asked separately. The refusal has its own section at the foot of this
  // file; this one is about the geometry. Same separation as
  // tests/card-text.js and tests/card-body.js.
  const type = async (html) => {
    await page.evaluate((t) => {
      const st = window.__card.getState();
      st.text.cbHead = t;
      window.__card.setState(st);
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

  /* ---- EVERY LINE INKS ON ONE EDGE ---- */

  // DISPLAY TYPE IS ALIGNED BY ITS INK, which is the Recipe card's rule.
  // On a pen the ink lands wherever each line's first glyph carries its left
  // side bearing -- measured here `W` 0, `C` 3, `p` 5, `O` 2, `D` 6 -- so
  // one headline set its three lines at three different x and the coral
  // box's two blocks at two more, beside a lockup that is artwork and inks
  // at its own edge. Scanned off the CANVAS, not off the layout.
  const inked = await page.evaluate(() => {
    const c = document.getElementById('canvas').getContext('2d');
    const d = c.getImageData(0, 0, 1200, 1500).data;
    const at = (x, y) => { const i = (y * 1200 + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const near = (p, t, tol) => p.every((v, i) => Math.abs(v - t[i]) <= tol);
    const left = (y0, y1, isBg, x0, x1) => {
      for (let x = x0; x < x1; x++) {
        for (let y = y0; y <= y1; y++) if (!isBg(at(x, y))) return x;
      }
      return null;
    };
    const l = window.__card.layout();
    const blk = (n) => l.blocks.find((x) => x.name === n);
    const band = (b, i) => [Math.round(b.baselines[i] - b.size * 0.78),
                            Math.round(b.baselines[i] + b.size * 0.08)];
    const onBlue = (p) => near(p, [66, 75, 166], 8);
    const onCoral = (p) => near(p, [255, 112, 89], 10);
    const onWhite = (p) => p.every((v) => v > 225);
    const head = blk('cbHead');
    return {
      logo: left(60, 170, onBlue, 60, 500),
      eyebrow: left(...band(blk('cbEyebrow'), 0), onCoral, 66, 900),
      title: left(...band(blk('cbTitle'), 0), onCoral, 66, 900),
      head: head.lines.map((_, i) => left(...band(head, i), onWhite, 262, 1160)),
    };
  });
  ok(Math.abs(inked.eyebrow - inked.logo) <= 1 && Math.abs(inked.title - inked.logo) <= 1,
     `the lockup, the eyebrow and the title ink on one edge -> `
     + `${inked.logo} / ${inked.eyebrow} / ${inked.title}`);
  ok(Math.max(...inked.head) - Math.min(...inked.head) <= 1,
     `and every line of the headline inks on its own -> ${inked.head.join(', ')}`);

  /* ---- BOTH BOXES FIT THEIR LONGEST LINE ---- */

  // Measured on the references: EX1's headline box runs x 261..1169 and its
  // last line inks to 1132, so 37px of padding each side, and its coral box
  // 65..925 with the title inking to 888. So a short line is answered by a
  // NARROWER BOX rather than by bigger type, and the old fixed widths are
  // ceilings. Read off the LAYOUT and then confirmed on the canvas.
  const headFit = async (text) => {
    await page.evaluate((t) => {
      const st = window.__card.getState();
      st.text.cbHead = t;
      window.__card.setState(st);
    }, text);
    await page.waitForTimeout(400);
    return page.evaluate(() => {
      const l = window.__card.layout();
      const b = l.blocks.find((x) => x.name === 'cbHead');
      const arrow = l.arrow ? b.size * 0.86 : 0;
      const w = b.lines.map((line, i) => window.__card.meme.measure(line, b.st, b.size)
        + (i === b.lines.length - 1 ? arrow : 0));
      return { size: b.size, lines: b.lines, box: l.headRect.w,
               widest: Math.max(...w), even: Math.min(...w) / Math.max(...w),
               over: l.overflow,
               note: document.getElementById('sizeNote').textContent.trim() };
    });
  };

  const fitted = await headFit('Who inspired you most');
  ok(Math.abs(fitted.box - (fitted.widest + 80)) <= 2,
     `the headline box is its longest line plus 40 each side -> box ${fitted.box} `
     + `against ${Math.round(fitted.widest)} + 80`);
  ok(fitted.box < 908,
     `so short copy gets a NARROWER box rather than bigger type -> ${fitted.box}`);
  ok(fitted.size === 88,
     `and the type keeps the brief's 88px -> ${fitted.size}px`);

  // The ceiling still holds: copy that fills the measure gets the old width.
  const wide = await headFit('What is your favourite thing about working on this show');
  ok(wide.box <= 908, `and the old fixed width is now the ceiling -> ${wide.box}`);

  /* ---- THE LADDER IS BOUNDED, AND SPENDS A STEP ONLY ON A GAIN ---- */

  // Ten points is the most the type may lose, so 78 is the floor.
  const deep = await headFit('What is the single most unexpected thing that has ever '
    + 'happened to you on a live broadcast in all your years on the show');
  ok(deep.size >= 78, `no size below 78 is ever set -> ${deep.size}px`);
  ok(deep.over && /Shorten headline/i.test(deep.note),
     `copy that fits at no size warns instead -> over=${deep.over}, "${deep.note}"`);

  // Measured: this sets three ragged lines at 88 and two nearly equal ones
  // further down the ladder. A step is spent because it REDUCES A LINE,
  // which is the only reason the card spends one.
  const evened = await headFit('Who would you cast as the lead in a remake');
  ok(evened.size < 88 && evened.even > 0.85,
     `a ragged setting is evened out by one step -> ${evened.size}px, `
     + `evenness ${evened.even.toFixed(2)}, ${evened.lines.length} lines`);

  // And a setting that no size improves keeps 88 rather than shrinking for
  // nothing -- the card is not asked to fill every inch of its box.
  const kept = await headFit('Which co-star would you most want to be stranded '
    + 'on a desert island with');
  ok(kept.size === 88,
     `copy no size sets more evenly keeps 88 -> ${kept.size}px, `
     + `evenness ${kept.even.toFixed(2)}`);

  // A SECOND DECLINED CASE, and this one is here because it USED TO STEP.
  // At the face's own spacing it reached three lines at 78 and was taken;
  // the TODAY templates' spacing made its lines wider, so it now sets four
  // at every size in the ladder and 88 correctly stands. Read off the
  // LADDER rather than the outcome, so this checks the reasoning: no size
  // reaches three lines, and the best gain on offer is far short of the
  // 0.08 a step has to earn. If someone later lowers the floor or the gain,
  // this is what notices.
  const ladder = await page.evaluate(() => window.__card
    .cbLadder('What was the hardest scene to shoot and why do you think that was'));
  const fits = ladder.filter((c) => !c.over);
  const bestGain = Math.max(...fits.map((c) => c.even - fits[0].even));
  ok(fits.length === ladder.length && fits.every((c) => c.n === 4),
     `no size in the bounded ladder reaches three lines -> `
     + ladder.map((c) => `${c.size}:${c.n}L`).join(' '));
  ok(bestGain < 0.08,
     `so the best gain on offer cannot earn a step -> +${bestGain.toFixed(3)} `
     + `against the 0.08 required`);
  const declined = await headFit('What was the hardest scene to shoot and '
    + 'why do you think that was');
  ok(declined.size === 88 && declined.lines.length === 4,
     `and the copy keeps the brief's 88px in four lines -> ${declined.size}px, `
     + `${declined.lines.length} lines`);

  // THE CARET STAYS ON THE GLYPHS, which is the invariant every wrapping
  // change in this repository has to answer: the overlay is given the
  // canvas's own breaks, so a hit-test on each line's first character must
  // land on that character.
  await headFit('Which co-star would you most want to be stranded on a desert island with');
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

  await page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    el.innerHTML = 'Which Sarah J. Mass Character would you play? TKTKTKTKTK';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);

  /* ---- THE ARROW ---- */

  ok((await layout()).arrow, 'the arrow is on by default');
  await reveal(page, '#cbArrowToggle'); await page.click('#cbArrowToggle');
  await page.waitForTimeout(350);
  ok(!(await layout()).arrow, 'and it can be turned off');
  await reveal(page, '#cbArrowToggle'); await page.click('#cbArrowToggle');
  await page.waitForTimeout(300);

  // IT IS NEVER DRAWN OUTSIDE THE BOX. `CB_HEAD_W - CB_HEAD_PAD * 2` IS the
  // wrapping measure, so a last line that fills it leaves the arrow's 0.86em
  // nowhere to go -- and the box, being `min(CB_HEAD_W, ...)`, used to cap
  // silently and let the mark be drawn past its own edge. The ladder keeps
  // it inside on anything TYPED; a card LOADED past four lines is not an
  // edit and is not refused, so there the arrow is HELD instead.
  const heldArrow = await page.evaluate(async () => {
    const st = window.__card.getState();
    st.text.cbHead = 'This is where you ask the question that you want answered and '
                   + 'this is where the headline will go sometimes';
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 420));
    const l = window.__card.layout();
    return { over: l.overflow, held: !!l.arrowHeld, drawn: !!l.arrow, box: l.headRect.w,
             right: l.headRect.x + l.headRect.w };
  });
  ok(heldArrow.over && heldArrow.held && !heldArrow.drawn && heldArrow.box <= 908,
     `copy the card cannot fit holds the arrow rather than drawing it outside the `
     + `box -> over ${heldArrow.over}, held ${heldArrow.held}, drawn ${heldArrow.drawn}, `
     + `box ${heldArrow.box} ending at ${heldArrow.right}`);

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
  await reveal(page, '#cbPhotoRemove'); await page.click('#cbPhotoRemove');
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
  await reveal(page, '#cbPhotoReset'); await page.click('#cbPhotoReset');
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
  // Put its copy back: the checks below click into it, and an empty block
  // has one caret offset wherever it is clicked.
  await page.evaluate(() => {
    const el = document.getElementById('edCbEyebrow');
    el.innerHTML = 'Our 1 Question for';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);

  /* ---- THE EDITING STATE CAN BE SEEN ---- */

  // The card leaves `ink` at White, so until syncInkVars() covered these
  // three blocks the headline -- charcoal on a WHITE box -- had a white
  // caret, a white placeholder, a white selection and white rings, and
  // there was nothing at all to show where the writer was typing. Each
  // block's caret must be the colour the CANVAS fills it with.
  const editing = await page.evaluate(() => {
    const names = { edCbEyebrow: 'cbEyebrow', edCbTitle: 'cbTitle', edCbHead: 'cbHead' };
    const l = window.__card.layout();
    return Object.keys(names).map((id) => {
      const b = l.blocks.find((x) => x.name === names[id]);
      const cs = getComputedStyle(document.getElementById(id));
      return { id, ink: b.inkHex, caret: cs.caretColor };
    });
  });
  const asRGB = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  ok(editing.every((e) => e.caret === asRGB(e.ink)),
     'every block\'s caret is the ink the canvas fills it with -> '
     + editing.map((e) => `${e.id.replace('edCb', '')} ${e.caret}`).join(', '));

  // And a click on the words activates that block and puts the caret under
  // the pointer, which is the whole of editing on the card itself.
  const clickable = [];
  for (const id of ['edCbEyebrow', 'edCbTitle', 'edCbHead']) {
    const where = await page.evaluate((blockId) => {
      const names = { edCbEyebrow: 'cbEyebrow', edCbTitle: 'cbTitle', edCbHead: 'cbHead' };
      const b = window.__card.layout().blocks.find((x) => x.name === names[blockId]);
      const r = document.getElementById('canvas').getBoundingClientRect();
      const sx = r.width / 1200, sy = r.height / 1500;
      const at = (dx) => ({ x: r.left + (b.st.boxLeft + dx) * sx,
                            y: r.top + (b.baselines[0] - b.size * 0.3) * sy });
      const off = (p) => {
        const rng = document.caretRangeFromPoint(p.x, p.y);
        return rng ? rng.startOffset : -1;
      };
      const near = at(8), far = at(150);
      return { near, top: (document.elementFromPoint(near.x, near.y) || {}).id,
               offNear: off(near), offFar: off(far) };
    }, id);
    await page.mouse.click(where.near.x, where.near.y);
    const active = await page.evaluate(() => (document.activeElement || {}).id);
    clickable.push({ id, active, top: where.top, moved: where.offFar !== where.offNear });
  }
  ok(clickable.every((c) => c.active === c.id && c.top === c.id && c.moved),
     'and a click on the words activates that block and moves the caret -> '
     + clickable.map((c) => `${c.id.replace('edCb', '')}: active ${c.active}, `
       + `top ${c.top}, caret moved ${c.moved}`).join(' | '));

  /* ---- THE BOX IS A HARD FLOOR: AN EDIT THAT OVERRUNS IT IS REFUSED ---- */

  // The card used to warn and go on taking copy, so the writer could type
  // past four lines and watch the arrow be drawn outside the white box. It
  // joins the mechanism the text card's floor above the lockup and the meme
  // card's captions already use -- `guardedBlocks()` / `refuseEdit()` -- so
  // the keystroke that would cross the line is put back, markup and caret
  // together, and the warning says why. Deleting can only shorten, so it
  // always passes and the writer can always edit their way out.
  await page.evaluate(async () => {
    const st = window.__card.getState();
    st.text.cbHead = 'This is where';
    st.text.cbTitle = 'DAISY EDGAR JONES';
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 400));
  });
  const grow = await page.evaluate(async (words) => {
    const el = document.getElementById('edCbHead');
    let last = null;
    for (let n = 4; n <= words.length; n++) {
      const text = words.slice(0, n).join(' ');
      el.innerHTML = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 280));
      // The canvas writes its own breaks back into the overlay, so a newline
      // where a space was is NOT a refusal; the WORDS are what must survive.
      const got = el.textContent.replace(/\s+/g, ' ').trim();
      if (got !== text) {
        return { n, kept: got === last, got,
                 note: document.getElementById('sizeNote').textContent.trim(),
                 lines: window.__card.layout().blocks
                   .find((b) => b.name === 'cbHead').lines.length };
      }
      last = text;
    }
    return { n: null };
  }, ('This is where you ask the question that you want answered and this is '
    + 'where the headline will go sometimes and if it is longer still').split(' '));
  ok(grow.n && grow.kept && grow.lines === 4,
     `copy that would overrun the box is refused whole: at ${grow.n} words the card keeps `
     + `the ${grow.n - 1} that fitted, in ${grow.lines} lines`);
  ok(grow.note.replace(/\u26a0\s*/, '') === 'Shorten headline.',
     `and says so, in those words -> "${grow.note}"`);

  // Typing ON at the floor is the case the writer actually hits: not one
  // keystroke but a whole phrase. Neither the copy nor a single pixel moves.
  const typedOn = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    const px = () => document.getElementById('canvas').getContext('2d')
      .getImageData(0, 0, 1200, 1500).data.join(',');
    const before = { text: el.textContent, px: px() };
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.execCommand('insertText', false, ' and more copy besides,'.repeat(8));
    await new Promise((x) => setTimeout(x, 500));
    return { text: el.textContent === before.text, pixels: px() === before.px,
             note: document.getElementById('sizeNote').textContent.trim() };
  });
  ok(typedOn.text && typedOn.pixels,
     'typing on at the floor changes neither the copy nor a single pixel of the card');
  ok(/Shorten headline/.test(typedOn.note), 'and the warning is there to say why');

  // Deleting always passes, so the writer is never stuck.
  const freed = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.textContent = el.textContent.split(/\s+/).slice(0, 5).join(' ');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((x) => setTimeout(x, 450));
    return { note: document.getElementById('sizeNote').textContent.trim(),
             over: window.__card.layout().overflow };
  });
  ok(!freed.over && freed.note === '',
     `and deleting always passes, so the warning clears -> "${freed.note}"`);

  // THE TOP BOX IS GUARDED TOO, in the other direction: it grows DOWNWARD
  // from a fixed top while the headline box grows upward from a fixed foot,
  // so the floor is the two of them meeting. Deliberately generous -- it
  // catches the composition being destroyed, not mere length -- because
  // there is no reference for a tighter limit on the coral box.
  const topGuard = await page.evaluate(async (chunk) => {
    const el = document.getElementById('edCbTitle');
    let last = el.textContent;
    for (let n = 1; n <= 12; n++) {
      el.innerHTML = chunk.repeat(n);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 280));
      const note = document.getElementById('sizeNote').textContent.trim();
      if (note) {
        const l = window.__card.layout();
        return { n, note, kept: el.textContent.replace(/\s+/g, ' ').trim()
                   === last.replace(/\s+/g, ' ').trim(),
                 clear: l.coralRect.y + l.coralRect.h <= l.headRect.y };
      }
      last = el.textContent;
    }
    return { n: null };
  }, 'DAISY EDGAR JONES AND THE CAST ');
  ok(topGuard.n && topGuard.kept && topGuard.clear,
     `a title that would walk the coral box into the headline box is refused too, `
     + `and the card keeps the one that cleared it -> at ${topGuard.n} repetitions`);
  ok(topGuard.note.replace(/\u26a0\s*/, '') === 'Shorten title.',
     `and the warning names the block the writer can do something about -> `
     + `"${topGuard.note}"`);

  // A card LOADED with more copy than fits is NOT an edit and is not
  // refused: there the clip to four lines and the warning are what keep it
  // off the photograph. The rule tests/card-text.js already records.
  const loaded = await page.evaluate(async () => {
    const st = window.__card.getState();
    st.text.cbTitle = 'DAISY EDGAR JONES';
    st.text.cbHead = 'What is the single most unexpected thing that has ever happened '
                   + 'to you on a live broadcast in all your years on the show';
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 450));
    return { text: document.getElementById('edCbHead').textContent.length,
             over: window.__card.layout().overflow,
             lines: window.__card.layout().blocks
               .find((b) => b.name === 'cbHead').lines.length,
             note: document.getElementById('sizeNote').textContent.trim() };
  });
  ok(loaded.text > 100 && loaded.over && loaded.lines === 4
     && /Shorten headline/.test(loaded.note),
     `a card LOADED past the limit keeps every character, clips to `
     + `${loaded.lines} lines and warns -> "${loaded.note}"`);

  /* ---- ENTER IS A MANUAL LINE BREAK ---- */

  // The break lives in the CLEAN TEXT MODEL -- `clean` beside `display`, the
  // Food engine's own, ported because the first attempt (teach
  // `inlineParas()` to keep the newline, and nothing else) made the canvas's
  // own SOFT breaks read back as the writer's and freeze. The invariant that
  // catches that, and the five entry routes, are tests/card-wrapping.js;
  // what is checked here is the key itself.
  //
  // Worth knowing, because this file used to assert the other thing: the
  // breaks below are the BALANCED ones. `cbBalanceHard()` splits on the
  // writer's break and balances each piece on its own, so "Your headline
  // goes here" is set evenly rather than greedily. The old expectation --
  // "Your headline goes / here" -- was the FROZEN output of the regression,
  // where the canvas's break after "goes" had become a second hard break.
  const setHead = (t) => page.evaluate(async (x) => {
    const st = window.__card.getState();
    st.text = { ...st.text, cbHead: x };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 380));
  }, t);
  const enterBefore = (word) => page.evaluate(async (w) => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const at = el.textContent.indexOf(w);
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, seen = 0, node = null, off = 0;
    while ((n = walk.nextNode())) {
      if (seen + n.data.length >= at) { node = n; off = at - seen; break; }
      seen += n.data.length;
    }
    const r = document.createRange(); r.setStart(node, off); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await new Promise((x2) => setTimeout(x2, 420));
    const l = window.__card.layout();
    return { lines: l.blocks.find((b) => b.name === 'cbHead').lines,
             text: el.textContent };
  }, word);

  await setHead('Your headline goes here and can extend up to four lines');
  const broke = await enterBefore('and can');
  ok(broke.lines.join(' | ') === 'Your headline | goes here | and can extend | up to four lines',
     `Enter puts the word that follows the caret on the next line -> `
     + broke.lines.join(' / '));
  // ENTER ABSORBS THE SPACE IT STANDS IN FOR, which is the Food engine's own
  // rule and here is the same measured reason: the white box is sized to the
  // line's ADVANCE, so a trailing space would draw a box wider than its ink.
  ok(!/ \n/.test(broke.text) && /here$/.test(broke.lines[1]),
     `and absorbs the space it stands in for -> ${JSON.stringify(broke.lines[1])}`);

  // THE BREAK SURVIVES. The balancer splits on it before it wraps anything,
  // so it is never moved back -- the brief's "if the user deliberately
  // places a word on its own line, do not automatically move it back".
  const heldBreak = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('insertText', false, ' now');
    await new Promise((x) => setTimeout(x, 420));
    return window.__card.layout().blocks.find((b) => b.name === 'cbHead').lines;
  });
  ok(/here$/.test(heldBreak[1]) && /^and/.test(heldBreak[2]) && heldBreak.length === 4,
     `and survives the next edit rather than being rebalanced away -> `
     + heldBreak.join(' / '));

  // AND BACKSPACE PUTS THE SPACE BACK, so the two are exact inverses and
  // deleting a break never runs the words together.
  const rejoined = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const at = el.textContent.indexOf('\n') + 1;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, seen = 0, node = null, off = 0;
    while ((n = walk.nextNode())) {
      if (seen + n.data.length >= at) { node = n; off = at - seen; break; }
      seen += n.data.length;
    }
    const r = document.createRange(); r.setStart(node, off); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));
    await new Promise((x) => setTimeout(x, 420));
    return el.textContent;
  });
  ok(/goes here/.test(rejoined),
     `deleting a break rejoins the words with their space -> `
     + `${JSON.stringify(rejoined.slice(0, 30))}`);

  // THE CARET STAYS ON THE GLYPHS ACROSS A MANUAL BREAK, which is the
  // invariant every wrapping change in this repository answers.
  await setHead('Your headline goes here and can extend up to four lines');
  await enterBefore('and can');
  const brokeCaret = await page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbHead');
    const cv = document.getElementById('canvas').getBoundingClientRect();
    const sx = cv.width / 1200, sy = cv.height / 1500;
    const text = el.textContent;
    const out = [];
    let idx = 0;
    b.lines.forEach((ln, i) => {
      const want = text.indexOf(ln, idx);
      idx = want + ln.length;
      const rg = document.caretRangeFromPoint(cv.left + (b.st.boxLeft + 6) * sx,
                                              cv.top + (b.baselines[i] - b.size * 0.3) * sy);
      if (!rg) { out.push({ want, got: -1 }); return; }
      const probe = document.createRange();
      probe.selectNodeContents(el); probe.setEnd(rg.startContainer, rg.startOffset);
      out.push({ want, got: probe.toString().length });
    });
    return out;
  });
  ok(brokeCaret.every((c) => Math.abs(c.got - c.want) <= 1),
     `and the caret lands on each line's first character -> `
     + brokeCaret.map((c) => `${c.got}/${c.want}`).join(' '));

  /* ---- THE NAME SHRINKS BEFORE IT WRAPS ---- */

  // The headline's own bounded ladder, 88 down to 78 -- ten points, the
  // approved limit -- for the largest size that sets the name on ONE line.
  // Measured: "Savannah Guthrie Jr" advances 811 against the 805 measure at
  // 88 and 793 at 86, so it steps once; "Christopher Montgomery" is 881
  // even at 78, so it keeps 88 and wraps, which is what the brief asks for.
  const nameAt = (n) => page.evaluate(async (x) => {
    const st = window.__card.getState();
    st.text = { ...st.text, cbTitle: x };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 340));
    const b = window.__card.layout().blocks.find((y) => y.name === 'cbTitle');
    return { size: b.size, lines: b.lines.length };
  }, n);
  const shortName = await nameAt('First and Last Name');
  ok(shortName.size === 88 && shortName.lines === 1,
     `an ordinary name keeps the reference's 88 on one line -> ${shortName.size}px`);
  const stepped = await nameAt('Savannah Guthrie Jr');
  ok(stepped.size < 88 && stepped.size >= 78 && stepped.lines === 1,
     `one that overruns steps down inside the ten points -> ${stepped.size}px, `
     + `${stepped.lines} line`);
  const wrapped = await nameAt('Christopher Montgomery');
  ok(wrapped.size === 88 && wrapped.lines === 2,
     `and one no size can hold keeps 88 and wraps -> ${wrapped.size}px, `
     + `${wrapped.lines} lines`);
  await nameAt('First and Last Name');
  await setHead('Your headline goes here and can extend up to four lines');

  /* ---- THE CARD IS PROOFREAD, AND THE HIDDEN TODAY BLOCKS ARE NOT ---- */

  // `headlineCard()` answered TRUE on a commercial card, so the proofreader
  // attached to the hidden TODAY eyebrow, headline and dek and never once
  // to the three blocks on screen -- the fault the meme card already fixed.
  // Asserted by BEHAVIOUR rather than by a field list: a misspelling typed
  // into the headline has to come back tagged with that block's own name.
  // The dictionary is fetched on the first focus of a field, never at page
  // load, so the block is focused and the check waits for it.
  const proof = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    el.innerHTML = 'Teh hardest scene to shoot';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const all = window.proofreadUI.issues();
      if (all.length) return all.map((x) => `${x.field}:${x.text}`);
    }
    return [];
  });
  ok(proof.some((x) => x.startsWith('cbHead:')),
     `the headline on screen is proofread -> ${proof.join(', ') || 'nothing found'}`);
  ok(!proof.some((x) => /^(eyebrow|headline|dek):/.test(x)),
     `and the hidden TODAY blocks are not -> ${proof.join(', ')}`);
  await setHead('Your headline goes here and can extend up to four lines');

  /* ---- AND THE EXPORT IS THE PREVIEW ---- */

  const same = await page.evaluate(async () => {
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d').drawImage(img, 0, 0);
    const count = (buf) => { let n = 0;
      for (let y = 1050; y < 1380; y += 3) for (let x = 262; x < 1168; x += 3) {
        const i = (y * 1200 + x) * 4;
        if (buf[i] > 240 && buf[i + 1] > 240 && buf[i + 2] > 240) n++;
      } return n; };
    return { file: count(c.getContext('2d').getImageData(0, 0, 1200, 1500).data),
             live: count(document.getElementById('canvas').getContext('2d')
               .getImageData(0, 0, 1200, 1500).data) };
  });
  ok(Math.abs(same.live - same.file) <= 40,
     `the white headline box is the same in the file as on screen -> `
     + `${same.live} against ${same.file}`);

  // THE GRID CUT LINE. A 4:5 card is drawn at 3:4 in the profile grid, so
  // 37.5px comes off each side: measured, the headline box's own right edge
  // at 1169 is 6.5 past it, but its TYPE pens at 301 and ends 40 inside the
  // box, so no letter is ever cut. Asserted rather than assumed.
  const grid = await page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbHead');
    const cut = window.SafeAreas
      ? window.SafeAreas.visible('ig-grid', 1200, 1500)
      : { x0: 37.5, x1: 1162.5 };
    const widest = Math.max(...b.lines.map((ln) =>
      window.__card.meme.measure(ln, b.st, b.size)));
    return { cut, inkRight: b.st.boxLeft + widest, boxRight: l.headRect.x + l.headRect.w };
  });
  ok(grid.inkRight <= grid.cut.x1,
     `no headline letter is cut by the Instagram grid -> type ends at `
     + `${Math.round(grid.inkRight)}, the cut line is ${grid.cut.x1}`);

  /* ---- AND THE COLOURS ARE THE TEMPLATE'S: THREE PRESETS, NOT A PICKER ---- */

  const colours = await page.evaluate(() => ({
    ground: !!document.getElementById('cbGroundRow'),
    box: !!document.getElementById('cbBoxRow'),
    presets: [...document.querySelectorAll('#cbColourRow button')].map((b) => b.dataset.v),
    labels: [...document.querySelectorAll('#cbColourRow button')].map((b) => b.textContent.trim()),
  }));
  ok(!colours.ground && !colours.box,
     `no free colour control is offered -> ${JSON.stringify({ ground: colours.ground, box: colours.box })}`);
  ok(colours.presets.join() === 'blue,yellow,coral'
     && colours.labels.join() === 'Blue,Yellow,Coral',
     `three approved combinations, named by the ground -> ${colours.labels.join(', ')}`);

  // EVERY PRESET IS THE SAME CARD. Measured off the CANVAS, at the points
  // the two supplied references were measured at: the ground, the coloured
  // box, the eyebrow's and the title's ink and the headline box. The
  // references are the SAME four swatches rearranged -- scanning them gives
  // #ffe577 / #fe7058 / #424ba6, i.e. these after JPEG rounding -- so what
  // is asserted here is the committed value and the reference agrees with
  // it to one level per channel.
  const WANT = {
    blue:   { ground: '#424ca7', box: '#ff7059', eyebrow: '#ffffff', title: '#ffe477' },
    yellow: { ground: '#ffe477', box: '#424ca7', eyebrow: '#ffffff', title: '#ff7059' },
    coral:  { ground: '#ff7059', box: '#ffe477', eyebrow: '#ff7059', title: '#424ca7' },
  };
  const readPreset = (key) => page.evaluate(async (k) => {
    document.querySelector(`#cbColourRow button[data-v="${k}"]`).click();
    await new Promise((x) => setTimeout(x, 380));
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(0, 0, 1200, 1500).data;
    const at = (x, y) => { const i = (y * 1200 + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const hex = (p2) => '#' + p2.map((v) => v.toString(16).padStart(2, '0')).join('');
    const l = window.__card.layout();
    // A block's own ink: the commonest colour in the band above its first
    // baseline that is NOT the box it sits on -- most of that band is box.
    const box = hex(at(600, 200));
    const inkOf = (name) => {
      const b = l.blocks.find((x) => x.name === name);
      const seen = new Map();
      for (let y = Math.round(b.baselines[0] - b.size * 0.6);
           y <= Math.round(b.baselines[0] - b.size * 0.2); y++) {
        for (let x = 100; x < 900; x++) {
          const c = hex(at(x, y));
          if (c !== box) seen.set(c, (seen.get(c) || 0) + 1);
        }
      }
      return [...seen.entries()].sort((a, b2) => b2[1] - a[1]).map((e) => e[0]);
    };
    const logo = new Map();
    for (let y = 85; y < 145; y++) for (let x = 100; x < 405; x++) {
      const c = hex(at(x, y)); logo.set(c, (logo.get(c) || 0) + 1);
    }
    return {
      live: window.__card.getState().cbColour,
      ground: hex(at(30, 1450)), box: hex(at(600, 200)), headbox: hex(at(600, 1370)),
      eyebrow: inkOf('cbEyebrow'), title: inkOf('cbTitle'),
      logo: [...logo.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 5).map((e) => e[0]),
      active: [...document.querySelectorAll('#cbColourRow button.active')].map((b) => b.dataset.v),
      geom: [l.coralRect.x, l.coralRect.w, Math.round(l.coralRect.y),
             l.well.x, l.well.y, l.well.w, l.well.h,
             l.headRect.x, Math.round(l.headRect.y)].join(),
    };
  }, key);

  let geom0 = null;
  for (const key of ['blue', 'yellow', 'coral']) {
    const r = await readPreset(key);
    const w = WANT[key];
    ok(r.live === key && r.active.join() === key,
       `choosing ${key} selects it and nothing else -> ${r.live}, active ${r.active.join()}`);
    ok(r.ground === w.ground && r.box === w.box && r.headbox === '#ffffff',
       `${key}: ground ${r.ground}, box ${r.box}, headline box ${r.headbox}`);
    // The ink is the block's own, and NOT the box it sits on -- which is
    // what catches a preset that changed the fill and forgot the type.
    ok(r.eyebrow[0] === w.eyebrow && r.title[0] === w.title,
       `${key}: eyebrow ${r.eyebrow[0]}, title ${r.title[0]}`);
    // The lockup is artwork and cannot be recoloured in code, so there is a
    // file per preset. On the two new ones it is ONE flat ink; on the first
    // it is the original multi-colour mark.
    const flat = key === 'blue'
      ? r.logo.includes('#ffffff') && r.logo.includes('#ff7059') && r.logo.includes('#ffe477')
      : r.logo[0] === (key === 'yellow' ? '#424ca7' : '#ffffff');
    ok(flat, `${key}: its own lockup is drawn -> ${r.logo.join(' ')}`);
    // NOT ONE EDGE MOVES. The ask was "just the colors that change".
    if (geom0 === null) geom0 = r.geom;
    ok(r.geom === geom0, `${key}: every edge is where it was -> ${r.geom}`);
  }

  // The preset is the CARD's, so it survives a round trip through state.
  const trip = await page.evaluate(async () => {
    const st = window.__card.getState();
    const saved = st.cbColour;
    document.querySelector('#cbColourRow button[data-v="blue"]').click();
    await new Promise((x) => setTimeout(x, 250));
    window.__card.setState(st);
    await new Promise((x) => setTimeout(x, 350));
    return { saved, back: window.__card.getState().cbColour,
             pill: document.querySelector('#cbColourRow button.active').dataset.v,
             // A record saved before the presets existed carries none.
             legacy: (() => { const old = { ...st }; delete old.cbColour;
                              window.__card.setState(old);
                              return window.__card.getState().cbColour; })() };
  });
  ok(trip.back === trip.saved && trip.pill === trip.saved,
     `the colour rides in the card's own state -> ${trip.saved} back as ${trip.back}, pill ${trip.pill}`);
  ok(trip.legacy === 'blue',
     `and a record from before the presets falls back to the one the card was drawn in -> ${trip.legacy}`);

  // A SERIES IS ONE COLOUR: a new card opens in the live one, while every
  // other field still starts from the template.
  const carried = await page.evaluate(async () => {
    document.querySelector('#cbColourRow button[data-v="coral"]').click();
    await new Promise((x) => setTimeout(x, 250));
    const fresh = window.__card.blankDoc('commercial');
    return { colour: fresh.cbColour, photo: fresh.cbPhoto, name: fresh.filename };
  });
  ok(carried.colour === 'coral' && !carried.photo && carried.name === '',
     `a new card opens in the colour you are working in -> ${carried.colour}, `
     + `photo ${JSON.stringify(carried.photo)}`);

  // THE EDITING CHROME FOLLOWS THE GROUND and still never reaches the file.
  // White at 0.08 and 0.45 is invisible on the Yellow preset, so the empty
  // well would read as nothing at all; memeBoxInk()'s answer is used, so a
  // preset added later is covered without a list.
  const wellChrome = await page.evaluate(async () => {
    const out = {};
    const px = () => {
      const l = window.__card.layout();
      const d = document.getElementById('canvas').getContext('2d')
        .getImageData(0, 0, 1200, 1500).data;
      // a point ON the dashed edge, a little in from the well's top-left
      const i = ((l.well.y + 2) * 1200 + (l.well.x + 20)) * 4;
      const g = ((l.well.y + 200) * 1200 + 30) * 4;        // the bare ground
      return { edge: [d[i], d[i + 1], d[i + 2]], ground: [d[g], d[g + 1], d[g + 2]] };
    };
    for (const k of ['blue', 'yellow', 'coral']) {
      document.querySelector(`#cbColourRow button[data-v="${k}"]`).click();
      await new Promise((x) => setTimeout(x, 350));
      const p2 = px();
      out[k] = Math.max(...p2.edge.map((v, j) => Math.abs(v - p2.ground[j])));
    }
    return out;
  });
  ok(Object.values(wellChrome).every((v) => v > 24),
     `the empty well is visible on every ground -> `
     + Object.entries(wellChrome).map(([k, v]) => `${k} ${v}`).join(', '));

  // The hover and focus RINGS are CSS and are white; on a light box they
  // vanish, which is the meme caption's recorded bug. The two blocks on the
  // coloured box take `.on-light` when the box is light, derived with the
  // same memeBoxInk().
  const rings = await page.evaluate(async () => {
    const out = {};
    for (const k of ['blue', 'yellow', 'coral']) {
      document.querySelector(`#cbColourRow button[data-v="${k}"]`).click();
      await new Promise((x) => setTimeout(x, 300));
      out[k] = ['edCbEyebrow', 'edCbTitle', 'edCbHead']
        .map((id) => document.getElementById(id).classList.contains('on-light'));
    }
    return out;
  });
  // Measured, white against each box: 2.72 on Blue's coral, 7.44 on
  // Yellow's blue, 1.26 on Coral's yellow -- against charcoal's 4.14, 1.52
  // and 8.92. So Yellow keeps the white set and the other two take the dark
  // one. Blue's rings DO change, and that is a fix rather than drift: 2.72
  // is under the 3:1 minimum for non-text contrast, so the default card's
  // own rings were already too faint. None of this reaches a file.
  ok(rings.blue.join() === 'true,true,true'
     && rings.yellow.join() === 'false,false,true'
     && rings.coral.join() === 'true,true,true',
     `the rings take whichever set reads on the box -> `
     + Object.entries(rings).map(([k, v]) => `${k} [${v.join(',')}]`).join(' '));

  /* ---- HIGHLIGHT, ON THE CHARCOAL COPY AND NOWHERE ELSE ---- */

  // The yellow band is the Commercial Break family's third emphasis, and the
  // Title card has it now: it was built for the Quote card and the pass was
  // called inside that card's own branch, so this card -- which has a
  // charcoal headline of its own on a white box -- got none.
  //
  // WITHIN THE FAMILY IT IS OFFERED ON CHARCOAL COPY ONLY, which is the whole
  // answer to contrast rather than a mechanism for it: this card's eyebrow is
  // white and its title is yellow on the Blue preset, so a highlight behind
  // either would be unreadable (white on yellow measures 1.26:1) or invisible.
  // The eligible block is DERIVED from `inkHex`, the colour the canvas
  // actually fills it with, so the three presets are answered without a list.
  await page.selectOption('#cardTypeSelect', 'commercial');
  await page.waitForTimeout(420);
  const markState = async (id) => {
    await page.evaluate((x) => {
      const el = document.getElementById(x);
      el.focus();
      const sel = getSelection(); const r = document.createRange();
      r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
    }, id);
    await page.waitForTimeout(140);
    return page.$eval('#markBtn', (b) => ({ off: b.disabled, why: b.title }));
  };
  const mEyebrow = await markState('edCbEyebrow');
  const mTitle = await markState('edCbTitle');
  const mHead = await markState('edCbHead');
  ok(!mHead.off && mEyebrow.off && mTitle.off,
     'the headline can be highlighted and the eyebrow and the title cannot'
     + ` -> head ${!mHead.off}, eyebrow ${!mEyebrow.off}, title ${!mTitle.off}`);
  // THE REASON IS THE ONE THAT APPLIES, not one message for both gates: a
  // writer on this card's yellow title and a writer on a TODAY card are being
  // told different things.
  ok(/charcoal/.test(mTitle.why),
     `and the disabled title says which gate failed -> \u201c${mTitle.why}\u201d`);

  // THE BUTTON ACTUALLY DOES IT. Driven through the real control rather than
  // by writing <mark> into the markup, because that is exactly the route the
  // Discussion card's own suite took -- and it is why a live button that did
  // nothing at all shipped: syncEmphasisRow() allowed the card while
  // emphasise() still tested `isCbQuote()`. One predicate answers both now.
  const yellowIn = (rect) => page.evaluate((r) => {
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(r.x, r.y, r.w, r.h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 255) <= 4 && Math.abs(d[i + 1] - 228) <= 4
          && Math.abs(d[i + 2] - 119) <= 4) n++;
    }
    return n;
  }, rect);

  await setHead('Who would you cast as the lead in a remake');
  await page.waitForTimeout(220);
  const plainL = await layout();
  const plainBox = await page.evaluate(() => window.__card.layout().headRect);
  const plainArrow = await page.evaluate(() => window.__card.layout().arrowBaseline);
  const plainLines = await page.evaluate(() => window.__card.layout()
    .blocks.find((b) => b.name === 'cbHead').lines.join('|'));
  const plainYellow = await yellowIn(plainBox);

  await setHead('Who would you cast as <mark>the lead</mark> in a remake');
  await page.waitForTimeout(220);
  const markBox = await page.evaluate(() => window.__card.layout().headRect);
  const markArrow = await page.evaluate(() => window.__card.layout().arrowBaseline);
  const markLines = await page.evaluate(() => window.__card.layout()
    .blocks.find((b) => b.name === 'cbHead').lines.join('|'));
  const markL = await layout();
  const markYellow = await yellowIn(markBox);

  ok(markYellow > plainYellow + 5000,
     `the highlight paints the family's yellow behind the words -> ${plainYellow}`
     + ` to ${markYellow} pixels inside the white box`);

  // A HIGHLIGHT MOVES NO GLYPH, which on THIS card is a stronger statement
  // than on the Quote card: its boxes FIT THEIR OWN LONGEST LINE and its
  // arrow is reserved on the last line, so a changed advance would move the
  // box, re-break the copy or shift the arrow. EM_MARK is masked off every
  // face lookup with EM_FACE, which is what makes the advance identical.
  ok(markBox.w === plainBox.w && markBox.x === plainBox.x,
     `and the headline box is the width it was -> ${plainBox.w} then ${markBox.w}`);
  ok(markLines === plainLines
     && markL.blocks.find((b) => b.name === 'cbHead').size
        === plainL.blocks.find((b) => b.name === 'cbHead').size,
     `the lines and the chosen size are unchanged -> ${markLines.split('|').length} lines at `
     + `${markL.blocks.find((b) => b.name === 'cbHead').size}px`);
  ok(markArrow === plainArrow,
     `and the arrow sits where it sat -> ${plainArrow} then ${markArrow}`);

  // THE TYPE IS DRAWN OVER THE YELLOW, not hidden under it: the band is one
  // pass before any type, the meme strips' own shape, because a band is
  // taller than the pitch and interleaving would paint the second band over
  // the first line's descenders.
  const inkOverYellow = await page.evaluate(() => {
    const r = window.__card.layout().headRect;
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(r.x, r.y, r.w, r.h).data;
    // the yellow band's own bounding box, then the charcoal inside it
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const o = (y * r.w + x) * 4;
      if (Math.abs(d[o] - 255) <= 4 && Math.abs(d[o + 1] - 228) <= 4
          && Math.abs(d[o + 2] - 119) <= 4) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return 0;
    let ink = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const o = (y * r.w + x) * 4;
      if (Math.abs(d[o] - 54) <= 8 && Math.abs(d[o + 1] - 59) <= 8
          && Math.abs(d[o + 2] - 67) <= 8) ink++;
    }
    return ink;
  });
  ok(inkOverYellow > 2000,
     `with the charcoal type over it -> ${inkOverYellow} charcoal pixels inside the band`);

  // IT IS THE CARD'S CONTENT, so it survives the record and reaches the file:
  // getState() carries each block's innerHTML and the sanitiser keeps <mark>.
  // The decoded JPG is read back rather than trusted, which is what says the
  // preview and the export are the same canvas.
  const keptMark = await page.evaluate(() => {
    const st = window.__card.getState();
    window.__card.setState(st);
    return window.__card.getState().text.cbHead;
  });
  await page.waitForTimeout(340);
  const markInFile = await page.evaluate(async () => {
    const r = window.__card.layout().headRect;
    const url = await window.__card.exportURL();
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const d = c.getContext('2d').getImageData(r.x, r.y, r.w, r.h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 255) <= 12 && Math.abs(d[i + 1] - 228) <= 12
          && Math.abs(d[i + 2] - 119) <= 12) n++;
    }
    return n;
  });
  ok(/<mark>/.test(keptMark) && Math.abs(markInFile - markYellow) / markYellow < 0.02,
     `it survives save and reopen and reaches the file -> ${markYellow} on the canvas,`
     + ` ${markInFile} in the decoded JPG`);

  await setHead('Who would you cast as the lead in a remake');
  await page.waitForTimeout(220);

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
