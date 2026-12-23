// Automatic wrapping is a RENDERING decision, never a content mutation.
//
// This suite exists because that rule was broken. The Commercial Break
// blocks were given `data-breaks` so Enter could work, and `inlineParas()`
// was taught to keep the newline -- one line, no model. But
// `syncEditableBreaks()` writes the canvas's chosen SOFT breaks into the
// overlay as real newline characters, so the very next read handed the
// engine its own breaks back as if the writer had typed them. They FROZE:
// each further word could only extend the last frozen piece, and the size
// ladder then spent all ten of its points evening out a rag it had made
// itself. Typed word by word a headline came out in four lines at 78px
// where the same copy LOADED set in three at 82.
//
// So the central assertion here is the invariant that would have caught it
// on day one, and it is deliberately not a hash or a number:
//
//   THE SAME CONTENT AND THE SAME INTENTIONAL BREAKS MUST PRODUCE THE SAME
//   LINES HOWEVER THEY WERE ENTERED
//
// -- typed character by character, typed word by word, pasted whole, loaded
// from a record, and saved and reopened in a new tab. Any divergence
// between those five is this fault, whatever else it looks like.
//
// The rest is the behaviour around it: Enter and Backspace either side of a
// break, editing on both sides of one, deleting and reflowing, one line to
// four, widows, the arrow, copy past the floor, the one-time correction of
// cards saved by the broken build, and the exported file agreeing with the
// preview.
//
// Driven on Franchises, because the Commercial Break card is where the
// model lives; the TODAY and Cooking Club invariants that say the fix
// reached nothing else are asserted in their own suites.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const FR = `${BASE}/social-templates/franchises/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

// The copy from the screenshot that started this. It is long enough to need
// three lines and short enough that the ladder has an opinion about them.
const COPY = 'This looks wonky because now it goes to the next line and it';

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('CON: ' + m.text());
  });

  const open = async () => {
    await page.goto(FR, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__card && window.__card.exportURL);
    await page.waitForFunction(() => window.__carousel && window.__carousel.whenReady);
    await page.evaluate(() => window.__carousel.whenReady());
    await page.waitForTimeout(900);
  };
  const reopen = async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__card && window.__card.exportURL);
    await page.evaluate(() => window.__carousel.whenReady());
    await page.waitForTimeout(900);
  };

  // What a wrapping decision actually is: the lines drawn, the size chosen
  // and the box fitted to them -- plus the content the card would SAVE, which
  // is the half the regression corrupted.
  const read = () => page.evaluate(() => {
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbHead');
    return { lines: b.lines, size: b.size, box: l.headRect.w,
             stored: window.__card.getState().text.cbHead,
             note: document.getElementById('sizeNote').textContent.trim() };
  });
  const sig = (r) => `${JSON.stringify(r.lines)}|${r.size}|${r.box}`;
  const setHead = (t) => page.evaluate(async (x) => {
    const st = window.__card.getState();
    st.text = { ...st.text, cbHead: x };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 420));
  }, t);
  const clear = () => setHead('');

  // Typing. `insertText` at the end of the block is exactly what a keystroke
  // does to a contenteditable, and it goes through the same `input` listener
  // the keyboard does -- which is where the model is recovered. A BREAK is
  // the real Enter key, because that is the only way a writer can make one:
  // `execCommand('insertText', '\n')` is recorded in CLAUDE.md as writing no
  // newline at all, which is why neither engine uses it.
  const feed = (chunks) => page.evaluate(async (list) => {
    const el = document.getElementById('edCbHead');
    for (const piece of list) {
      el.focus();
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.execCommand('insertText', false, piece);
      await new Promise((x) => setTimeout(x, 70));
    }
    await new Promise((x) => setTimeout(x, 300));
  }, chunks);
  const caretToEnd = () => page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  // `grain` turns one line of copy into the pieces a route feeds it in.
  const typeIn = async (copy, grain) => {
    const segs = copy.split('\n');
    for (let i = 0; i < segs.length; i++) {
      if (i) {
        await caretToEnd();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(260);
      }
      const chunks = grain === 'char'
        ? segs[i].split('')
        : segs[i].split(' ').map((w, j) => (j ? ' ' : '') + w);
      await feed(chunks);
    }
    await page.waitForTimeout(420);
  };
  const paste = (t) => page.evaluate(async (x) => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', x);
    el.dispatchEvent(new ClipboardEvent('paste',
      { clipboardData: dt, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 520));
  }, t);

  // Putting the caret in front of a word -- counted on the OVERLAY's text,
  // which is where the caret lives, and which carries the canvas's own soft
  // breaks as characters.
  const caretBefore = (word, nth) => page.evaluate(([w, n]) => {
    const el = document.getElementById('edCbHead');
    el.focus();
    let at = -1;
    for (let i = 0; i <= (n || 0); i++) at = el.textContent.indexOf(w, at + 1);
    if (at < 0) return false;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = null; let off = 0; let seen = 0; let t;
    while ((t = walk.nextNode())) {
      if (seen + t.data.length >= at) { node = t; off = at - seen; break; }
      seen += t.data.length;
    }
    if (!node) return false;
    const r = document.createRange(); r.setStart(node, off); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    return true;
  }, [word, nth]);
  // Real key presses, because a synthetic KeyboardEvent carries no browser
  // default: where the engine deliberately leaves a key to the browser --
  // Backspace over a break the CANVAS chose -- a dispatched event does
  // nothing at all, and the check would pass by accident.
  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(460);
  };

  await open();

  /* ======================================================================
     1. THE FIVE ENTRY ROUTES
     ====================================================================== */

  const routes = {};
  await clear(); await typeIn(COPY, 'char');
  routes['char by char'] = await read();
  await clear(); await typeIn(COPY, 'word');
  routes['word by word'] = await read();
  await clear(); await paste(COPY);
  routes.pasted = await read();
  await setHead(COPY);
  routes.loaded = await read();

  // A REAL reload in the same browser context, which is what closing and
  // reopening the tab is. The card has to be committed for the store to keep
  // it, and typing has already done that.
  await page.evaluate(() => window.__carousel.flush());
  await reopen();
  routes['saved + reopened'] = await read();

  const names = Object.keys(routes);
  const ref = sig(routes.loaded);
  names.forEach((k) => {
    ok(sig(routes[k]) === ref,
       `${k.padEnd(17)} -> ${routes[k].size}px, ${routes[k].lines.length} lines, `
       + `box ${routes[k].box} -> ${routes[k].lines.join(' / ')}`);
  });
  ok(new Set(names.map((k) => sig(routes[k]))).size === 1,
     'ALL FIVE ENTRY ROUTES AGREE -- the same content gives the same lines, '
     + 'the same size and the same box however it was entered');

  // And the half of it the regression corrupted: the card SAVES the writer's
  // characters, never the canvas's chosen breaks.
  ok(names.every((k) => !/\n/.test(routes[k].stored)),
     `no route writes a break into the stored copy -> `
     + `${JSON.stringify(routes['char by char'].stored.slice(0, 44))}...`);

  /* ======================================================================
     2. A MANUAL BREAK IS CONTENT, AND SURVIVES EVERY ROUTE TOO
     ====================================================================== */

  // The same invariant with an intentional break in the copy: it must be
  // kept, it must not be moved, and the five routes must still agree.
  //
  // "Kept where it was put" is asserted STRUCTURALLY rather than against a
  // literal set of lines: the balancer chooses the breaks inside each piece,
  // so what must be true is that the writer's break ENDS a line and the copy
  // after it STARTS the next -- not that the piece around it is set one
  // particular way.
  const HARD = 'Your headline goes here\nand can extend up to four lines';
  const onBoundary = (r) => r.lines.some((l, i) => /here$/.test(l)
    && r.lines[i + 1] && /^and/.test(r.lines[i + 1]));

  const hardRoutes = {};
  await clear(); await typeIn(HARD, 'char');
  hardRoutes['char by char'] = await read();
  await clear(); await typeIn(HARD, 'word');
  hardRoutes['word by word'] = await read();
  await clear(); await paste(HARD);
  hardRoutes.pasted = await read();
  await setHead(HARD);
  hardRoutes.loaded = await read();
  await page.evaluate(() => window.__carousel.flush());
  await reopen();
  hardRoutes['saved + reopened'] = await read();

  Object.keys(hardRoutes).forEach((k) => {
    ok(sig(hardRoutes[k]) === sig(hardRoutes.loaded),
       `with a manual break, ${k.padEnd(17)} -> ${hardRoutes[k].size}px, `
       + hardRoutes[k].lines.join(' / '));
  });
  ok(Object.values(hardRoutes).every((r) => r.stored === HARD),
     'the writer\'s break is stored by every route, and nothing else is');
  ok(Object.values(hardRoutes).every(onBoundary),
     `and the break is kept where it was put rather than rebalanced away -> `
     + hardRoutes.loaded.lines.join(' / '));

  /* ======================================================================
     3. ENTER AND BACKSPACE, AND WHICH BREAK IS WHICH
     ====================================================================== */

  const PLAIN = 'Your headline goes here and can extend up to four lines';
  await setHead(PLAIN);
  ok(await caretBefore('and can'), 'caret placed in front of "and can"');
  await press('Enter');
  let r3 = await read();
  ok(r3.stored === HARD && onBoundary(r3),
     `Enter puts the following word on the next line -> ${r3.lines.join(' / ')}`);
  // ENTER ABSORBS THE SPACE IT STANDS IN FOR: the white box is sized to the
  // line's ADVANCE, so a trailing space would draw a box wider than its ink.
  ok(!/ \n/.test(r3.stored) && r3.stored.length === PLAIN.length,
     `and absorbs the space it stands in for -> ${r3.stored.length} characters `
     + `against ${PLAIN.length}`);

  // BACKSPACE OVER THE WRITER'S BREAK PUTS THE SPACE BACK, so the two are
  // exact inverses and deleting a break never runs the words together.
  ok(await caretBefore('and can'), 'caret placed after the break');
  await press('Backspace');
  const r3a = await read();
  ok(r3a.stored === PLAIN,
     `Backspace over it restores the space -> ${JSON.stringify(r3a.stored.slice(14, 32))}`);

  // BACKSPACE OVER A BREAK THE CANVAS CHOSE puts nothing back, because the
  // model already holds a space there -- and only the model can tell the two
  // apart, which is the whole reason it exists. Driven at the start of the
  // second DRAWN line, where the overlay holds a newline the writer never
  // typed.
  const soft = await page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
    return { overlayBreaks: (el.textContent.match(/\n/g) || []).length,
             word: b.lines[1].split(' ')[0] };
  });
  ok(soft.overlayBreaks > 0,
     `the overlay holds ${soft.overlayBreaks} break(s) the writer never typed`);
  ok(await caretBefore(soft.word), `caret placed in front of "${soft.word}"`);
  await press('Backspace');
  const r3b = await read();
  ok(r3b.stored.length === PLAIN.length - 1 && !/\n/.test(r3b.stored)
     && !/  /.test(r3b.stored),
     `over a break the CANVAS chose it deletes one character and adds none `
     + `-> ${r3b.stored.length} characters against ${PLAIN.length}`);

  /* ======================================================================
     4. EDITING EITHER SIDE OF A BREAK
     ====================================================================== */

  await setHead(HARD);
  await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const node = walk.nextNode();
    const r = document.createRange(); r.setStart(node, 4); r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('insertText', false, ' own');
    await new Promise((x) => setTimeout(x, 460));
  });
  const r4a = await read();
  ok(/^Your own headline/.test(r4a.stored) && onBoundary(r4a),
     `an edit BEFORE the break leaves it where it is -> ${r4a.lines.join(' / ')}`);

  await caretToEnd();
  await page.evaluate(async () => {
    document.execCommand('insertText', false, ' now');
    await new Promise((x) => setTimeout(x, 460));
  });
  const r4b = await read();
  ok(/lines now$/.test(r4b.stored) && onBoundary(r4b),
     `and an edit AFTER it leaves it too -> ${r4b.lines.join(' / ')}`);
  ok(r4b.stored.split('\n').length === 2,
     `one break in, one break stored -> ${JSON.stringify(r4b.stored)}`);

  /* ======================================================================
     5. DELETION REFLOWS, AND GOES BACK WHERE IT CAME FROM
     ====================================================================== */

  // Typing into a headline and deleting back to what it was must return the
  // card to the layout it had. Under the regression it could not: the breaks
  // frozen on the way out stayed frozen on the way back. The added copy is
  // short enough to be ACCEPTED -- an edit past the floor is refused, and a
  // refusal would make this pass without testing anything.
  const TAIL = ' in a remake';
  await setHead('Who would you cast as the lead');
  const base = await read();
  await caretToEnd();
  await page.evaluate(async (t) => {
    document.execCommand('insertText', false, t);
    await new Promise((x) => setTimeout(x, 480));
  }, TAIL);
  const grown = await read();
  ok(sig(grown) !== sig(base) && grown.stored.endsWith(TAIL),
     `the copy really grew -> ${base.lines.length} lines at ${base.size}px, `
     + `then ${grown.lines.length} at ${grown.size}px`);
  await page.evaluate(async (n) => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null; let t;
    while ((t = walk.nextNode())) last = t;
    const r = document.createRange();
    r.setStart(last, last.data.length - n);
    r.setEnd(last, last.data.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('delete');
    await new Promise((x) => setTimeout(x, 480));
  }, TAIL.length);
  const backAgain = await read();
  ok(sig(backAgain) === sig(base) && backAgain.stored === base.stored,
     `and taking it away again returns the same layout -> `
     + `${backAgain.lines.length} lines at ${backAgain.size}px, `
     + `box ${backAgain.box} against ${base.box}`);

  /* ======================================================================
     6. ONE LINE TO FOUR, AND WHAT A STEP COSTS
     ====================================================================== */

  // A line count is a MAXIMUM, never a target: one line is a correct result
  // and the card does not reach for the fourth.
  const cases = [
    ['One line only', 1],
    ['Who would you cast as the lead', 2],
    ['This looks wonky because now it goes to the next line and it', 3],
    ['What is your favourite thing about working on this show every single day', 4],
  ];
  for (const [copy, want] of cases) {
    await setHead(copy);
    const r = await read();
    ok(r.lines.length === want && r.size >= 78 && r.size <= 88 && !r.note,
       `${want} line${want > 1 ? 's' : ''} at ${r.size}px, no warning `
       + `-> ${r.lines.join(' / ')}`);
  }

  // THE LADDER IS BOUNDED TO TEN POINTS and 78 is a hard floor -- so copy
  // that cannot fit keeps 88 and warns rather than being shrunk further.
  await setHead('Which Sarah J. Mass character would you choose to play in a film '
              + 'adaptation and why exactly is that the one you picked above the rest');
  const over = await read();
  ok(over.size >= 78 && /Shorten headline/.test(over.note),
     `copy that fits at no size keeps its size and warns -> ${over.size}px, `
     + `"${over.note}"`);

  // AND A STEP IS SPENT ONLY ON A MEASURABLE GAIN. The card takes the
  // largest size outright when the rag is already even, so most copy stays
  // at 88; a step is earned by losing a LINE, never by filling one.
  const spend = await page.evaluate(async () => {
    const corpus = [
      'One line only',
      'Who would you cast as the lead',
      'Meet the cast of the brand new season',
      'What was the single best day you had on set this year',
      'Who would you cast as the lead in a remake',
    ];
    const out = [];
    for (const c of corpus) {
      const st = window.__card.getState();
      st.text = { ...st.text, cbHead: c };
      window.__card.setState(st);
      await new Promise((r) => setTimeout(r, 380));
      const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
      out.push({ c, size: b.size, n: b.lines.length });
    }
    return out;
  });
  const atTop = spend.filter((s) => s.size === 88).length;
  ok(spend.every((s) => s.size >= 78) && atTop >= 4,
     `${atTop} of ${spend.length} keep the full 88px, and none goes below 78 `
     + `-> ${spend.map((s) => `${s.size}/${s.n}L`).join(' ')}`);

  /* ======================================================================
     7. WIDOWS
     ====================================================================== */

  // The balancer's job: among the ways to set the copy in the lines it needs,
  // take the one with the least slack. A last line carrying one word is what
  // that drives out, and it is a COST inside the choice rather than a pass
  // afterwards.
  const widow = await page.evaluate(async () => {
    const corpus = [
      'This looks wonky because now it goes to the next line and it',
      'Here is the story of the song and the band behind it',
      'What is your favourite thing about working on this show every day',
      'Tell us about the one scene you will never forget filming',
    ];
    const out = [];
    for (const c of corpus) {
      const st = window.__card.getState();
      st.text = { ...st.text, cbHead: c };
      window.__card.setState(st);
      await new Promise((r) => setTimeout(r, 380));
      const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
      out.push({ lines: b.lines, last: b.lines[b.lines.length - 1].trim().split(/\s+/).length });
    }
    return out;
  });
  ok(widow.every((w) => w.last > 1),
     `no last line carries a single word -> `
     + widow.map((w) => `${w.last}w`).join(' '));

  /* ======================================================================
     8. THE ARROW STAYS INSIDE THE WHITE BOX
     ====================================================================== */

  // The arrow reserves room on the LAST line only, and that reservation is
  // part of FITTING rather than of filling: "does the mark fit the last line"
  // joins "is it within four lines" in the ladder's own test, so the ten
  // points absorb it. What must be true of every headline the card accepts
  // is that the mark is DRAWN INSIDE THE BOX -- which is the fault a
  // screenshot showed, the arrow sitting outside the white box with the card
  // merely warning.
  const arrowCorpus = [
    'One line only',
    'Who would you cast as the lead',
    'Meet the cast of the brand new season',
    'This looks wonky because now it goes to the next line and it',
    'Here is the story of the song and the band behind it',
    'What is your favourite thing about working on this show every single day',
  ];
  const arrows = await page.evaluate(async (list) => {
    const out = [];
    for (const c of list) {
      const st = window.__card.getState();
      st.text = { ...st.text, cbHead: c };
      window.__card.setState(st);
      await new Promise((r) => setTimeout(r, 400));
      const l = window.__card.layout();
      const b = l.blocks.find((x) => x.name === 'cbHead');
      out.push({ c, arrow: l.arrow, held: l.arrowHeld, over: !!l.overflow,
                 box: l.headRect.w, size: b.size, n: b.lines.length });
    }
    return out;
  }, arrowCorpus);
  ok(arrows.every((a) => a.box <= 908),
     `no headline makes a box wider than the ceiling -> `
     + `${Math.max(...arrows.map((a) => a.box))} at most`);
  ok(arrows.every((a) => (a.arrow && !a.held) || a.over),
     `the mark is drawn inside the box on every headline the card accepts `
     + `-> ${arrows.filter((a) => a.arrow && !a.held).length} of ${arrows.length}`);
  ok(arrows.every((a) => a.size >= 78 && a.size <= 88 && a.n <= 4),
     `and each is set inside the ladder, within four lines -> `
     + arrows.map((a) => `${a.size}/${a.n}L`).join(' '));

  // WHERE IT STILL HAS NOWHERE TO GO -- a card LOADED past four lines -- it
  // is HELD rather than drawn outside the box, which is the picture's own
  // rule. Measured: that takes the over-long card's box from the capped 908
  // back to 883.
  await setHead('Which Sarah J. Mass character would you choose to play in a film '
              + 'adaptation and why exactly is that the one you picked above the rest');
  const heldArrow = await page.evaluate(() => {
    const l = window.__card.layout();
    return { arrow: l.arrow, held: l.arrowHeld, box: l.headRect.w, over: !!l.overflow };
  });
  ok(heldArrow.held && !heldArrow.arrow && heldArrow.over && heldArrow.box <= 908,
     `copy past the ceiling holds the mark rather than drawing it outside `
     + `-> box ${heldArrow.box}, drawn ${heldArrow.arrow}`);

  // AND TURNING IT OFF IS NOT A REMEDY, which is why the warning does not
  // offer it: measured, copy that is over with the mark on is over with it
  // off as well.
  const offToo = await page.evaluate(async () => {
    document.getElementById('cbArrowToggle').click();
    await new Promise((r) => setTimeout(r, 440));
    const l = window.__card.layout();
    const note = document.getElementById('sizeNote').textContent.trim();
    document.getElementById('cbArrowToggle').click();
    await new Promise((r) => setTimeout(r, 400));
    return { over: !!l.overflow, arrow: l.arrow, note };
  });
  ok(offToo.over && !offToo.arrow && /Shorten headline/.test(offToo.note)
     && !/arrow/i.test(offToo.note),
     `with the mark off the copy is still over, and the warning says only `
     + `"${offToo.note}"`);

  /* ======================================================================
     9. AN EDIT PAST THE FLOOR IS REFUSED, NOT TRUNCATED
     ====================================================================== */

  await setHead('What is your favourite thing about working on this show every single day');
  const settled = await read();
  const refused = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('insertText', false, ' and what would you change about it');
    await new Promise((x) => setTimeout(x, 480));
    const l = window.__card.layout();
    const b = l.blocks.find((x) => x.name === 'cbHead');
    return { lines: b.lines, size: b.size, box: l.headRect.w, text: el.textContent,
             note: document.getElementById('sizeNote').textContent.trim() };
  });
  ok(sig(refused) === sig(settled) && /Shorten headline/.test(refused.note),
     `an edit that overruns the box changes not one pixel and warns -> `
     + `${refused.size}px, ${refused.lines.length} lines, "${refused.note}"`);
  const recovered = await page.evaluate(async () => {
    const el = document.getElementById('edCbHead');
    el.focus();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null; let t;
    while ((t = walk.nextNode())) last = t;
    const r = document.createRange();
    r.setStart(last, Math.max(0, last.data.length - 12));
    r.setEnd(last, last.data.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('delete');
    await new Promise((x) => setTimeout(x, 460));
    return document.getElementById('sizeNote').textContent.trim();
  });
  ok(recovered === '' || !/Shorten/.test(recovered),
     `and a deletion always passes, so the writer can edit back out -> `
     + `"${recovered}"`);

  /* ======================================================================
     10. CARDS SAVED BY THE BROKEN BUILD ARE CORRECTED ONCE
     ====================================================================== */

  const legacy = await page.evaluate(async () => {
    const st = window.__card.getState();
    delete st.cbBreaksFixed;                        // as the broken build wrote it
    st.text = { ...st.text,
      cbHead: 'This looks\nwonky because\nnow it goes\nto the next line and it',
      cbTitle: 'First and\nLast Name' };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 460));
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
    const after = window.__card.getState();
    window.__card.setState({ ...after });           // and again, to prove it is once
    await new Promise((r) => setTimeout(r, 420));
    return { lines: b.lines, size: b.size,
             head: after.text.cbHead, title: after.text.cbTitle,
             marker: after.cbBreaksFixed, recovery: after.cbLegacyText,
             twice: window.__card.getState().text.cbHead };
  });
  // 80px since the card took the TODAY templates' spacing; it was 82 at the
  // face's own. The LINES are what this check is about and they are the same
  // three either way.
  ok(!/\n/.test(legacy.head) && !/\n/.test(legacy.title)
     && legacy.lines.length === 3 && legacy.size === 80,
     `the frozen breaks are collapsed and the copy sets as it should `
     + `-> ${legacy.size}px, ${legacy.lines.join(' / ')}`);
  ok(legacy.recovery && /\n/.test(legacy.recovery.cbHead)
     && /\n/.test(legacy.recovery.cbTitle),
     'the original is kept in the record as a recovery copy');
  ok(legacy.marker === true && legacy.twice === legacy.head,
     'the marker is written, so the correction cannot run twice');

  // AND A BREAK TYPED TODAY IS NOT TOUCHED, which is what the marker buys.
  const kept = await page.evaluate(async () => {
    const st = window.__card.blankDoc('commercial');
    st.text = { ...st.text, cbHead: 'A deliberate\nbreak the writer typed' };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 440));
    return { stored: window.__card.getState().text.cbHead,
             lines: window.__card.layout().blocks.find((b) => b.name === 'cbHead').lines };
  });
  ok(/\n/.test(kept.stored) && kept.lines[0] === 'A deliberate',
     `a card made today keeps the break the writer typed -> ${kept.lines.join(' / ')}`);

  /* ======================================================================
     11. THE CARET IS STILL ON THE GLYPHS
     ====================================================================== */

  // Every wrapping change in this repository answers this one, because the
  // overlay is handed the canvas's own breaks: a click on a line's first
  // glyph must land on that character.
  await setHead(HARD);
  const caret = await page.evaluate(() => {
    const el = document.getElementById('edCbHead');
    const b = window.__card.layout().blocks.find((x) => x.name === 'cbHead');
    const cv = document.getElementById('canvas').getBoundingClientRect();
    const sx = cv.width / 1200; const sy = cv.height / 1500;
    const text = el.textContent;
    const out = [];
    let at = 0;
    b.lines.forEach((line, i) => {
      const idx = text.indexOf(line, at);
      at = idx + line.length;
      const rg = document.caretRangeFromPoint(
        cv.left + (b.st.boxLeft + 6) * sx,
        cv.top + (b.baselines[i] - b.size * 0.3) * sy);
      if (!rg) { out.push([idx, -1]); return; }
      const probe = document.createRange();
      probe.selectNodeContents(el);
      probe.setEnd(rg.startContainer, rg.startOffset);
      out.push([idx, probe.toString().length]);
    });
    return out;
  });
  const worst = Math.max(...caret.map(([a, b2]) => Math.abs(a - b2)));
  ok(worst <= 1,
     `the caret lands within one character of each line's first, across a `
     + `manual break -> ${caret.map((p) => p.join('/')).join(' ')}`);

  /* ======================================================================
     12. THE EXPORT IS THE CARD ON SCREEN
     ====================================================================== */

  const exported = await page.evaluate(async () => {
    const url = window.__card.exportURL();
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const l = window.__card.layout();
    // Away from the box's own edges: JPEG subsamples chroma across a hard
    // boundary, so a pixel ON the edge says nothing about the encoding. And
    // away from the empty photo WELL, whose wash and dashed edge are editing
    // chrome the export deliberately leaves out -- that guard has its own
    // check in tests/franchises.js.
    const probe = [[l.headRect.x + 14, l.headRect.y + 14],
                   [l.headRect.x + l.headRect.w - 14, l.headRect.y + l.headRect.h - 14],
                   [l.coralRect.x + 14, l.coralRect.y + 14]];
    const live = document.getElementById('canvas').getContext('2d');
    return probe.map(([x, y]) => {
      const a = live.getImageData(x, y, 1, 1).data;
      const b = g.getImageData(x, y, 1, 1).data;
      return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
    });
  });
  ok(exported.every((d) => d <= 6),
     `the exported file's headline box is the preview's, corners and outside `
     + `-> deltas ${exported.join(', ')}`);

  /* ======================================================================
     THE SAME INVARIANT ON THE TODAY HEADLINE
     ======================================================================

     The eyebrow, the headline and the dek now take the writer's own breaks
     too, through the same clean-text model -- so this block is exactly the
     shape the invariant above is written for, and the fault it guards
     against is the one that would arrive here first.

     Driven on the Carousel Builder, with its own small helpers: the ids and
     the layout fields differ from the Commercial Break card's, and there is
     no fitted box to compare, so a TODAY signature is the lines and the size
     the sweep chose. */

  const SC = `${BASE}/social-templates/social-card/index.html`;
  const HEAD_COPY = 'A new season\nbegins this week on the show';

  const openSC = async () => {
    await page.goto(SC, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
    await page.waitForFunction(() => window.__carousel && window.__carousel.whenReady);
    await page.evaluate(() => window.__carousel.whenReady());
    await page.waitForTimeout(900);
  };
  const readSC = () => page.evaluate(() => {
    const l = window.__card.layout();
    return { lines: l.headLines, size: l.size,
             stored: window.__card.getState().text.headline,
             model: window.__card.blockRich('headline').text };
  });
  const sigSC = (r) => `${JSON.stringify(r.lines)}|${r.size}`;
  const setHeadSC = (t) => page.evaluate(async (x) => {
    const st = window.__card.getState();
    st.text = { ...st.text, headline: x };
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 440));
  }, t);
  const feedSC = (chunks) => page.evaluate(async (list) => {
    const el = document.getElementById('edHeadline');
    for (const piece of list) {
      el.focus();
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.execCommand('insertText', false, piece);
      await new Promise((x) => setTimeout(x, 60));
    }
    await new Promise((x) => setTimeout(x, 300));
  }, chunks);
  const typeInSC = async (copy, grain) => {
    const segs = copy.split('\n');
    for (let i = 0; i < segs.length; i++) {
      if (i) {
        await page.evaluate(() => {
          const el = document.getElementById('edHeadline');
          el.focus();
          const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(260);
      }
      const chunks = grain === 'char'
        ? segs[i].split('')
        : segs[i].split(' ').map((w, j) => (j ? ' ' : '') + w);
      await feedSC(chunks);
    }
    await page.waitForTimeout(420);
  };
  const pasteSC = (t) => page.evaluate(async (x) => {
    const el = document.getElementById('edHeadline');
    el.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', x);
    el.dispatchEvent(new ClipboardEvent('paste',
      { clipboardData: dt, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 520));
  }, t);

  await openSC();

  const todayRoutes = {};
  await setHeadSC(''); await typeInSC(HEAD_COPY, 'char');
  todayRoutes['char by char'] = await readSC();
  await setHeadSC(''); await typeInSC(HEAD_COPY, 'word');
  todayRoutes['word by word'] = await readSC();
  await setHeadSC(''); await pasteSC(HEAD_COPY);
  todayRoutes.pasted = await readSC();
  await setHeadSC(HEAD_COPY);
  todayRoutes.loaded = await readSC();
  await page.evaluate(() => window.__carousel.flush());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.evaluate(() => window.__carousel.whenReady());
  await page.waitForTimeout(900);
  todayRoutes['saved + reopened'] = await readSC();

  const todayNames = Object.keys(todayRoutes);
  const todayRef = sigSC(todayRoutes.loaded);
  todayNames.forEach((k) => {
    ok(sigSC(todayRoutes[k]) === todayRef,
       `TODAY ${k.padEnd(17)} -> ${todayRoutes[k].size}px, `
       + `${todayRoutes[k].lines.length} lines -> ${todayRoutes[k].lines.join(' / ')}`);
  });
  ok(new Set(todayNames.map((k) => sigSC(todayRoutes[k]))).size === 1,
     'ALL FIVE ENTRY ROUTES AGREE ON THE TODAY HEADLINE TOO');

  // And the half the regression corrupts first: the card stores the WRITER'S
  // break and none of the canvas's. One newline, wherever it was entered.
  ok(todayNames.every((k) => (todayRoutes[k].stored.match(/\n/g) || []).length === 1),
     'every route stores exactly the one break the writer made -> '
     + `${JSON.stringify(todayRoutes['char by char'].stored)}`);

  // A CARD SAVED BY AN OLDER BUILD carries the canvas's soft breaks in its
  // own copy -- `syncEditableBreaks()` has always written them into the
  // overlay, and the overlay is what was stored. They are collapsed ONCE.
  const todayLegacy = await page.evaluate(async () => {
    const st = window.__card.getState();
    st.text = { ...st.text, headline: 'Everything we know\nabout the finale so far' };
    delete st.headBreaksFixed;
    window.__card.setState(st);
    await new Promise((r) => setTimeout(r, 440));
    const first = window.__card.blockRich('headline').text;
    const again = window.__card.getState();
    window.__card.setState(JSON.parse(JSON.stringify(again)));
    await new Promise((r) => setTimeout(r, 440));
    return { first, second: window.__card.blockRich('headline').text,
             kept: !!again.headLegacyText, marked: !!again.headBreaksFixed };
  });
  ok(!/\n/.test(todayLegacy.first) && todayLegacy.first === todayLegacy.second,
     `a legacy TODAY card's frozen breaks are collapsed once and stay collapsed `
     + `-> ${JSON.stringify(todayLegacy.first)}`);
  ok(todayLegacy.kept && todayLegacy.marked,
     'with the original kept as a recovery copy and the marker written');

  if (errs.length) errs.forEach((e) => ok(false, e));
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
