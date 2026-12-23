// THE TODAY HEADLINE'S EDITORIAL LINE BREAKING: phrase grouping, punctuation,
// short interior lines, the alignment the block is set in, the bounded size
// step, and the writer's own breaks.
//
// Two things are checked at once and the second matters as much as the first:
// that the engine FIXES a real fault, and that it LEAVES ALONE copy whose
// setting is already good. An over-eager typesetter is worse than none, so
// every rule here ships with a true positive AND a near-miss beside it.
//
// The numbers are the ones recorded in CLAUDE.md, chosen off a twenty-headline
// corpus rather than picked: interior threshold 0.60, step gain 0.08, and an
// editorial step bounded at 10 points where a step taken to cure a FAULT may
// walk to the floor.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length,
                             { timeout: 20000 });
  await page.waitForTimeout(500);

  // The composition a headline actually gets: the size the sweep chose, the
  // lines, their widths, and the worst interior line as a share of the
  // longest -- which is the number every threshold below is expressed in.
  const set = async (text, align) => page.evaluate(async ([t, h]) => {
    if (h) window.__card.setAlign(h, null);
    const el = document.getElementById('edHeadline');
    el.innerHTML = '';
    el.textContent = t;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const l = window.__card.layout();
    const hs = window.__card.headStyle();
    const widths = l.headLines.map((x) => Math.round(window.__card.meme.measure(x, hs, l.size)));
    const mx = Math.max(...widths);
    const interior = widths.slice(0, -1).map((w) => w / mx);
    return {
      size: l.size, lines: l.headLines, widths,
      worst: interior.length ? Math.min(...interior) : 1,
      stepped: !!l.steppedDown,
      fault: window.__card.headFault(l.headLines, widths),
      shortMid: window.__card.shortMid(l.headLines, widths),
      splits: window.__card.splitSentences(l.headLines),
      ends: window.__card.sentenceEnds(l.headLines),
    };
  }, [text, align]);

  const SP = await page.evaluate(() => window.__card.TYPESET);
  ok(SP.midFrac === 0.60 && SP.stepGain === 0.08 && SP.stepSpan === 10,
     `the recorded constants are what ships -> midFrac ${SP.midFrac}, `
     + `stepGain ${SP.stepGain}, stepSpan ${SP.stepSpan}`);

  /* ---------------- the screenshot that prompted this ---------------- */

  // The case the brief was written around. At 90 the best three-line setting
  // is "This is your headline / text. Notice it / kerns for you." -- the full
  // stop stranded mid-line. Six points down the break lands on it.
  const shot = await set('This is your headline text. Notice it kerns for you.', 'center');
  ok(shot.lines.length === 2
     && shot.lines[0] === 'This is your headline text.'
     && shot.lines[1] === 'Notice it kerns for you.',
     `the headline breaks on its own full stop -> ${JSON.stringify(shot.lines)} at ${shot.size}px`);
  ok(shot.stepped && shot.size === 84,
     `a bounded step bought it: 90 -> ${shot.size}, within the ${SP.stepSpan}-point span`);
  ok(shot.splits === 0 && shot.ends === 1,
     'no sentence is left split across a break, and one break lands on a sentence end');

  /* ---------------- punctuation is PREFERRED, never forced ---------------- */

  // THE NEAR-MISS, and it is the important half. This copy is seventeen
  // points from its sentence-aligned setting and is ALREADY BALANCED at 90
  // (worst interior 0.88), so the largest approved size wins and the split
  // stands. "Preserve the largest approved font size when the composition is
  // already balanced" is the rule that decides it.
  const far = await set('She left the show in 2019. Here is what she is doing now.', 'center');
  ok(far.size === 90 && !far.stepped,
     `copy whose sentence break costs more than ${SP.stepSpan} points keeps its size `
     + `-> ${far.size}px, ${far.lines.length} lines`);
  ok(far.worst >= 0.60,
     `because it is already balanced -> worst interior ${far.worst.toFixed(2)}`);

  // And copy that ALREADY lands on its punctuation is not touched at all.
  const already = await set('Who would you cast as the lead in a remake? We have some ideas.', 'center');
  ok(already.size === 90 && !already.stepped && already.ends >= 1,
     `copy already broken on its question mark is left alone -> `
     + `${JSON.stringify(already.lines)} at ${already.size}px`);

  /* ---------------- short interior lines ---------------- */

  // TRUE POSITIVE: a two-word interior line at 56% of the longest, which the
  // old single-word `isolatedCount()` looked straight past.
  const shortMid = await set('A Decision on the Downtown Redevelopment System', 'center');
  ok(shortMid.worst >= 0.60 && shortMid.shortMid === 0,
     `a short multi-word interior line is cured -> ${JSON.stringify(shortMid.lines)} `
     + `at ${shortMid.size}px, worst ${shortMid.worst.toFixed(2)}`);
  ok(shortMid.stepped, 'and a fault-driven step may walk past the editorial span to do it');

  // NEAR-MISS: a perfectly good descending rag whose first line is 70% of the
  // longest. Above the threshold, so nothing happens to it.
  const goodRag = await set('Fifteen of the most extraordinary photographs taken anywhere last year', 'center');
  ok(!goodRag.stepped && goodRag.worst >= 0.60,
     `a good rag is left exactly as it was -> ${JSON.stringify(goodRag.lines)} `
     + `at ${goodRag.size}px, worst ${goodRag.worst.toFixed(2)}`);

  /* ---------------- the template's own copy never moves ---------------- */

  // The default card is a recorded invariant; its worst interior is 0.91, far
  // above the threshold, so the widened trigger cannot reach it. This is the
  // check that says so in this file rather than only in the hash.
  const dflt = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.innerHTML = '';
    el.textContent = 'Use Source Sans 3 Black at 65pt for Long Headlines and Keep '
      + 'Extended Headline Treatments Within Four Lines Maximum';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 320));
    const l = window.__card.layout();
    const hs = window.__card.headStyle();
    const w = l.headLines.map((x) => Math.round(window.__card.meme.measure(x, hs, l.size)));
    const mx = Math.max(...w);
    return { size: l.size, n: l.headLines.length, stepped: !!l.steppedDown,
             worst: Math.min(...w.slice(0, -1).map((x) => x / mx)) };
  });
  ok(dflt.size === 65 && dflt.n === 4 && !dflt.stepped && dflt.worst > 0.60,
     `the template's own copy is untouched -> ${dflt.size}px in ${dflt.n} lines, `
     + `worst ${dflt.worst.toFixed(2)}`);

  /* ---------------- alignment: silhouette vs rag ---------------- */

  // The term is a TIEBREAKER and fires rarely -- measured, 6 arrangements in
  // 717 over a random search. This is the recorded worked example: centred
  // takes an ascending silhouette, left takes the descending rag.
  const RAG = 'a yesterday into big nothing before recipe quick';
  const ragPick = await page.evaluate(async (t) => {
    const card = window.__card;
    const hs = card.headStyle();
    const BOX = card.geom.BOX_W;
    const size = 90;
    const M = (l) => card.meme.measure(l, hs, size);
    const greedy = [];
    let line = '';
    for (const w of t.split(' ')) {
      const n = line ? line + ' ' + w : w;
      if (line && M(n) > BOX) { greedy.push(line); line = w; } else line = n;
    }
    if (line) greedy.push(line);
    card.setAlign('center', null);
    const c = card.polishLines(t, greedy, hs, size);
    card.setAlign('left', null);
    const l = card.polishLines(t, greedy, hs, size);
    card.setAlign('center', null);
    const rises = (ls) => {
      const w = ls.map(M);
      let n = 0;
      for (let i = 1; i < w.length; i++) if (w[i] > w[i - 1]) n++;
      return n;
    };
    return { c, l, cRise: rises(c), lRise: rises(l) };
  }, RAG);
  ok(JSON.stringify(ragPick.c) !== JSON.stringify(ragPick.l),
     `the alignment is read -> centred ${JSON.stringify(ragPick.c)}, `
     + `left ${JSON.stringify(ragPick.l)}`);
  ok(ragPick.lRise < ragPick.cRise,
     `and the left setting descends where the centred one does not `
     + `-> ${ragPick.lRise} rising step(s) against ${ragPick.cRise}`);

  /* ---------------- the writer's own breaks ---------------- */

  // A break the WRITER typed is content: it is never moved by the balancer,
  // it survives a reload, and it is never removed to make copy fit.
  const manual = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.innerHTML = '';
    el.textContent = 'A new season';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    document.execCommand('insertText', false, 'begins this week on the show');
    await new Promise((r2) => setTimeout(r2, 350));
    const first = window.__card.layout().headLines.slice();
    // a second render must not rebalance it away
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r2) => setTimeout(r2, 350));
    return { first, again: window.__card.layout().headLines.slice(),
             model: window.__card.blockRich('headline').text,
             stored: window.__card.getState().text.headline };
  });
  ok(manual.first[0] === 'A new season',
     `the writer's break is kept where it was typed -> ${JSON.stringify(manual.first)}`);
  ok(JSON.stringify(manual.first) === JSON.stringify(manual.again),
     'and a re-render never moves it');
  ok((manual.model.match(/\n/g) || []).length === 1,
     `the model holds the writer's break and none of the canvas's -> `
     + `${JSON.stringify(manual.model)}`);
  ok((manual.stored.match(/\n/g) || []).length === 1,
     `and the stored card holds exactly that one -> ${JSON.stringify(manual.stored)}`);

  // ENTER AGAINST A BREAK THE CANVAS DREW promotes it rather than adding a
  // second beside it: no character is added, and the lines do not move.
  const promote = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.innerHTML = '';
    el.textContent = 'Everything we know about the finale';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 320));
    const before = window.__card.layout().headLines.slice();
    const at = before[0].length;
    el.focus();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let seen = 0, node;
    while ((node = walk.nextNode())) {
      if (seen + node.data.length >= at) {
        const r = document.createRange();
        r.setStart(node, at - seen); r.collapse(true);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        break;
      }
      seen += node.data.length;
    }
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 350));
    const model = window.__card.blockRich('headline').text;
    return { before, after: window.__card.layout().headLines.slice(), model };
  });
  ok(JSON.stringify(promote.before) === JSON.stringify(promote.after),
     `Enter against a drawn break promotes it and the lines do not move `
     + `-> ${JSON.stringify(promote.after)}`);
  ok((promote.model.match(/\n/g) || []).length === 1
     && promote.model.replace('\n', ' ') === 'Everything we know about the finale',
     `and no character is added or removed -> ${JSON.stringify(promote.model)}`);

  /* ---------------- the pass is still GATED ---------------- */

  // With the editorial pass off, the engine must be the greedy wrapper it
  // always was -- which is what says the behaviour above is this pass and
  // not something that crept into the wrap.
  const gated = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.innerHTML = '';
    el.textContent = 'A Decision on the Downtown Redevelopment System';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    window.__card.setTypeset(false);
    await new Promise((r) => setTimeout(r, 300));
    const off = window.__card.layout();
    window.__card.setTypeset(true);
    await new Promise((r) => setTimeout(r, 300));
    const on = window.__card.layout();
    return { off: off.headLines, offSize: off.size, on: on.headLines, onSize: on.size,
             control: !!document.getElementById('typesetToggle') };
  });
  ok(!gated.control && JSON.stringify(gated.off) !== JSON.stringify(gated.on),
     `the pass has no control and is what makes the difference -> off `
     + `${gated.offSize}px ${JSON.stringify(gated.off)}, on ${gated.onSize}px `
     + `${JSON.stringify(gated.on)}`);

  console.log(errs.length ? '\nJS ERRORS:\n  ' + errs.join('\n  ') : '');
  ok(!errs.length, 'no js errors');
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
