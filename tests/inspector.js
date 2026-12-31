// THE ARTKIT DESIGN INSPECTOR -- the card panel as three tabs.
//
// The panel was one surface laid out as a 24-column grid, with every control
// a style owns on screen at once: sixteen groups on a headline card, 667px of
// content in a 638px column, scrolling at every common window size. It is
// Background | Text | Elements in a 310px column now.
//
// WHAT THIS SUITE ASSERTS IS THE COMPONENT, NOT THE LOOK. Three things in
// particular, because each is a mechanism that could silently rot:
//
//   * A TAB IS A CSS FILTER ON `data-tab` AND NEVER THE `hidden` ATTRIBUTE.
//     `syncStyleBar()` in assets/carousel.js writes `hidden` on every sync to
//     say which groups belong to the selected card. Were the tabs to write it
//     too, the next sync would undo them -- the regression this repository
//     already records for `data-brand-off`. So the suite checks BOTH: that
//     the un-hidden count is unchanged (sixteen on a headline card, which
//     tests/card-invariants.js also pins), and that only one tab's worth is
//     DRAWN.
//   * A TAB WITH NOTHING IN IT IS NOT SHOWN, and the active one falls back
//     when it empties. A Commercial Break Discussion card has no Elements.
//   * `assets/toolbox.css` IS NOT EDITED. The decision was that sentence
//     case, the toggle switch and the 24px swatches reach the inspector only,
//     so the five editorial tools, Split Image and the Calendar do not move.
//     That is read off the FILE, because it is a promise about pages this
//     suite does not open.
//
// Everything here drives the real controls -- clicking the tab, clicking the
// switch -- rather than the state behind them. A control that cannot be
// reached by a click is the fault that shipped on the Discussion card's
// highlight button, where the gate enabled itself and swallowed the click.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const PAGES = {
  today: '/social-templates/social-card/index.html',
  jenna: '/social-templates/jenna-sheinelle/index.html',
  franchises: '/social-templates/franchises/index.html',
};

// What is DRAWN in the panel right now, in the order it is drawn.
const drawnRows = async (page) => page.evaluate(() => {
  const col = document.querySelector('.card-tools');
  return [...col.querySelectorAll('.control-group')]
    .filter((g) => {
      const p = g.closest('.tool-panel');
      return !g.hidden && !(p && p.hidden) && g.getBoundingClientRect().width > 0;
    })
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map((g) => [...g.classList].find((c) => c.startsWith('ctl-')));
});

// Every group the card has, tab or no tab -- carousel.js's own answer.
const liveRows = async (page) => page.evaluate(() => {
  const col = document.querySelector('.card-tools');
  return [...col.querySelectorAll('.control-group')].filter((g) => {
    const p = g.closest('.tool-panel');
    return !g.hidden && !(p && p.hidden);
  }).length;
});

// WHAT IS DRAWN, not what is classed. The first draft of this read
// `classList.contains('is-empty')`, and a bite test caught it: with the CSS
// rule that hides an empty tab renamed away, every tab rendered and the check
// still passed, because the JS was still MARKING them. The repository's own
// rule -- read the pixels, not the state -- applies to a suite as much as to
// an engine.
const openTabs = async (page) => page.evaluate(() =>
  [...document.getElementById('toolsTabs').children]
    .filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.tab));

const setStyle = async (page, s) => {
  await page.evaluate((x) => window.__carousel.setStyle(x), s);
  await page.waitForTimeout(450);
};

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  const open = async (url) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + url, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__inspector && window.__carousel, { timeout: 25000 });
    await p.waitForTimeout(1400);
    return p;
  };

  /* ---- 1. THE PANEL IS THERE, ON ALL THREE PAGES ---- */

  for (const [name, url] of Object.entries(PAGES)) {
    const p = await open(url);
    const m = await p.evaluate(() => ({
      title: document.getElementById('toolsTitle').textContent.trim(),
      fixed: document.getElementById('toolsTitle').hasAttribute('data-fixed'),
      tabs: [...document.getElementById('toolsTabs').children].map((b) => b.dataset.tab),
      role: document.getElementById('toolsTabs').getAttribute('role'),
      w: Math.round(document.querySelector('.card-tools').getBoundingClientRect().width),
      inspector: document.querySelector('.card-tools').classList.contains('is-inspector'),
    }));
    ok(m.inspector && m.title === 'Customize' && m.fixed
       && m.tabs.join(',') === 'background,text,elements' && m.role === 'tablist',
       `${name}: the inspector, headed Customize, with three tabs -> ${m.title}, [${m.tabs}]`);
    // The reference asks for 300-320. Narrowing it does NOT grow the card --
    // that is height-capped -- which the card check below is what says.
    ok(m.w >= 300 && m.w <= 320, `${name}: the panel is ${m.w}px, inside the 300-320 asked for`);
    await p.close();
  }

  /* ---- 2. THE SPLIT, AND THE COUNT THAT MUST NOT MOVE ---- */

  const today = await open(PAGES.today);
  const live = await liveRows(today);
  const split = {};
  for (const t of ['background', 'text', 'elements']) {
    await today.click(`#toolsTabs [data-tab="${t}"]`);
    await today.waitForTimeout(200);
    split[t] = (await drawnRows(today)).length;
  }
  ok(live === 16, `a headline card still has sixteen groups -> ${live}`);
  ok(split.background === 5 && split.text === 7 && split.elements === 4,
     `split 5 / 7 / 4 -> ${split.background} / ${split.text} / ${split.elements}`);
  ok(split.background + split.text + split.elements === live,
     'every group is in exactly one tab -- none lost, none counted twice');

  /* ---- 3. A TAB IS NOT THE `hidden` ATTRIBUTE ---- */

  // The whole component rests on this. If a tab ever wrote `hidden`, the
  // count above would fall to the active tab's share and carousel.js would
  // fight it on the next sync.
  const hiddenUsed = await today.evaluate(() =>
    [...document.querySelectorAll('.card-tools .control-group[data-tab]')]
      .filter((g) => {
        const p = g.closest('.tool-panel');
        return !g.hidden && !(p && p.hidden);
      }).length);
  ok(hiddenUsed === 16,
     `the tab filter leaves \`hidden\` alone -> ${hiddenUsed} groups still un-hidden`);

  /* ---- 4. THE ORDER IS THE REFERENCE'S ---- */

  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(200);
  ok((await drawnRows(today)).join(',')
     === 'ctl-image,ctl-bg,ctl-gradient,ctl-strength,ctl-height',
     'Background reads: image, colour, gradient, strength, height');
  await today.click('#toolsTabs [data-tab="elements"]');
  await today.waitForTimeout(200);
  ok((await drawnRows(today)).join(',')
     === 'ctl-logo,ctl-bubbles,ctl-support,ctl-social',
     'Elements reads: logo, bubbles, inset image, social comment');

  /* ---- 5. SETTINGS SURVIVE A TAB CHANGE ---- */

  // They survive by construction -- nothing is destroyed or rebuilt -- but
  // that is the brief's own requirement, so it is driven rather than argued.
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(150);
  await today.evaluate(() => {
    const s = document.getElementById('gradStrength');
    s.value = '0.33'; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await today.click('#toolsTabs [data-tab="text"]');
  await today.waitForTimeout(100);
  await today.click(`#alignX [data-v="left"]`);
  await today.waitForTimeout(250);
  await today.click('#toolsTabs [data-tab="elements"]');
  await today.waitForTimeout(100);
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(250);
  const kept = await today.evaluate(() => ({
    strength: document.getElementById('gradStrength').value,
    align: window.__card.getState().align.h,
  }));
  ok(kept.strength === '0.33' && kept.align === 'left',
     `a round trip through all three tabs keeps both settings -> strength ${kept.strength}, align ${kept.align}`);
  await today.evaluate(() => {
    const s = document.getElementById('gradStrength');
    s.value = '0.70'; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // Align lives on the Text tab, so it has to be opened before the button
  // can be clicked -- which is the whole point of the component and the one
  // thing every suite that drives a control had to learn.
  await today.click('#toolsTabs [data-tab="text"]');
  await today.waitForTimeout(150);
  await today.click(`#alignX [data-v="center"]`);
  await today.waitForTimeout(250);

  /* ---- 6. THE CONDITIONAL ROWS ---- */

  // The gradient's two sliders go when the scrim does, AND MUST NOT COME
  // BACK on the next sync. That second half is the `data-brand-off` fault:
  // both groups carry `data-styles`, so `syncStyleBar()` writes
  // `hidden = false` over them unless it is taught the engine's own switch.
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(150);
  const before = await drawnRows(today);
  await today.click('#gradToggle');
  await today.waitForTimeout(350);
  const off = await drawnRows(today);
  // A sync that does NOT change the card, which is the only kind that can
  // show the fault: `setStyle()` starts a new provisional card and resets
  // `shown.gradient`, so the sliders would come back legitimately and the
  // check would pass for the wrong reason. Committing the card on screen
  // runs `syncStyleBar()` over the very same state.
  await today.evaluate(() => {
    if (window.__carousel.isTemp()) window.__carousel.commitTemp();
    else window.__carousel.select(window.__carousel.current());
  });
  await today.waitForTimeout(500);
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(250);
  const afterSync = await drawnRows(today);
  ok(before.includes('ctl-strength') && before.includes('ctl-height')
     && !off.includes('ctl-strength') && !off.includes('ctl-height'),
     `the gradient's sliders go with the scrim -> [${off}]`);
  ok(!afterSync.includes('ctl-strength') && !afterSync.includes('ctl-height'),
     'and a carousel sync does not bring them back -- the data-brand-off fault');
  await today.click('#gradToggle');
  await today.waitForTimeout(350);
  const back = await drawnRows(today);
  ok(back.includes('ctl-strength') && back.includes('ctl-height'),
     'switching the scrim back on returns them');

  // THAT CHECK ALONE DOES NOT BITE, and a bite test is what showed it: the
  // engine re-renders after a commit, so `syncGradientEnabled()` re-hides the
  // pair even with `syncStyleBar()`'s `data-off` reader removed. Two things
  // hold the behaviour and only one of them is independent of render order,
  // so the READER is tested on its own -- on a group the gradient's own sync
  // never touches, which is the only way to see it work.
  const honoured = await today.evaluate(async () => {
    // IT MUST BE A GROUP THE SYNC LOOP ACTUALLY VISITS -- that loop reads
    // `[data-styles]`, and `.ctl-font` carries none, so the first draft of
    // this check was vacuous and a bite test is what found it. The inset
    // image is on a headline card and nothing else re-syncs it.
    const g = document.querySelector('.ctl-support');
    g.dataset.off = '1';
    g.hidden = true;
    // AND IT MUST BE A SYNC THAT ACTUALLY RUNS. `select(current())` is a
    // no-op while `current` is -1 -- a provisional card -- which made the
    // first two drafts of this check pass without `syncStyleBar()` ever
    // being called. `setStyle()` always syncs.
    window.__carousel.setStyle(window.__card.cardStyle());
    await new Promise((r) => setTimeout(r, 450));
    const still = g.hidden;
    delete g.dataset.off;
    return still;
  });
  ok(honoured,
     'and `syncStyleBar()` honours `data-off` on a group it would otherwise show');

  // The eyebrow's colour follows its switch.
  await today.click('#toolsTabs [data-tab="text"]');
  await today.waitForTimeout(150);
  const eyeOn = await drawnRows(today);
  await today.click('#eyebrowToggle');
  await today.waitForTimeout(350);
  const eyeOff = await drawnRows(today);
  await today.click('#eyebrowToggle');
  await today.waitForTimeout(350);
  ok(eyeOn.includes('ctl-eyebrow') && !eyeOff.includes('ctl-eyebrow'),
     `the eyebrow colour goes with the eyebrow -> [${eyeOff}]`);

  // A zoom with nothing to zoom is not built at all, where it used to be
  // built disabled.
  const zooms = await today.evaluate(() => {
    const vis = (el) => !!(el && el.getBoundingClientRect().width > 0);
    return { bg: vis(document.getElementById('bgZoom')),
             bubble: vis(document.getElementById('bubbleZoom')) };
  });
  ok(!zooms.bg && !zooms.bubble,
     'with no picture loaded neither zoom is on screen');

  /* ---- 7. TOGGLES ARE STILL CHECKBOXES ---- */

  // The switch is the SAME input restyled, never a replacement widget --
  // which is what means `gradToggle.checked` and the ten others go on
  // reading and writing the element they always did.
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(200);
  const sw = await today.evaluate(() => {
    const el = document.getElementById('gradToggle');
    const cs = getComputedStyle(el);
    return { tag: el.tagName, type: el.type, appearance: cs.appearance,
             w: Math.round(el.getBoundingClientRect().width) };
  });
  ok(sw.tag === 'INPUT' && sw.type === 'checkbox' && sw.appearance === 'none' && sw.w > 24,
     `a toggle is still an <input type=checkbox>, restyled -> ${sw.tag}/${sw.type}, ${sw.w}px wide`);

  /* ---- 8. COMPACT DID NOT BECOME CRAMPED ---- */

  // The same floors card-invariants.js pins, re-read here on the tab the
  // controls now live in: room comes from the layout, never from
  // compressing what is in it.
  await today.click('#toolsTabs [data-tab="background"]');
  await today.waitForTimeout(200);
  const sizes = await today.evaluate(() => ({
    slider: Math.round(Math.min(...['gradStrength', 'gradHeight']
      .map((id) => document.getElementById(id).getBoundingClientRect().width))),
    bg: Math.round(document.querySelector('.bg-swatch').getBoundingClientRect().width),
  }));
  await today.click('#toolsTabs [data-tab="text"]');
  await today.waitForTimeout(200);
  const sizes2 = await today.evaluate(() => ({
    seg: Math.round(Math.min(...[...document.querySelectorAll('#alignX button, #alignY button')]
      .map((b) => b.getBoundingClientRect().height))),
    ink: Math.round(document.querySelector('.ink-swatch').getBoundingClientRect().width),
  }));
  ok(sizes.slider >= 150 && sizes2.seg >= 32,
     `sliders ${sizes.slider}px wide and segmented buttons ${sizes2.seg}px tall, as before`);
  ok(sizes.bg === 24 && sizes2.ink === 24,
     `both kinds of swatch are 24px -> background ${sizes.bg}, ink ${sizes2.ink}`);

  /* ---- 9. SENTENCE CASE, AND THE LABELS A SUITE READS ---- */

  const labels = await today.evaluate(() => {
    const out = {};
    for (const g of document.querySelectorAll('.card-tools .control-group')) {
      const l = g.querySelector('.control-label');
      if (!l) continue;
      out[[...g.classList].find((c) => c.startsWith('ctl-'))] =
        [l.textContent.trim(), getComputedStyle(l).textTransform];
    }
    return out;
  });
  ok(Object.values(labels).every(([, t]) => t === 'none'),
     'no label is uppercased by the stylesheet');
  ok(labels['ctl-list'][0] === 'Text style' && labels['ctl-image'][0] === 'Background image'
     && labels['ctl-support'][0] === 'Inset image' && labels['ctl-social'][0] === 'Social comment',
     'and the four label texts other suites read are unchanged');
  await today.close();

  /* ---- 10. A TAB WITH NOTHING IN IT IS NOT SHOWN ---- */

  const fr = await open(PAGES.franchises);
  await setStyle(fr, 'cbdiscussion');
  const disc = await openTabs(fr);
  ok(disc.join(',') === 'background,text',
     `a Discussion card has no Elements tab -> [${disc}]`);
  // And the active tab falls back rather than leaving the panel blank.
  await setStyle(fr, 'cbquote');
  await fr.click('#toolsTabs [data-tab="elements"]');
  await fr.waitForTimeout(200);
  await setStyle(fr, 'cbdiscussion');
  const fell = await fr.evaluate(() => window.__inspector.active);
  const rows = await drawnRows(fr);
  ok(fell !== 'elements' && rows.length > 0,
     `switching to it off Elements falls back to ${fell} with ${rows.length} rows, not a blank panel`);
  await fr.close();

  /* ---- 11. EVERY CONTROL IS REACHABLE, ON EVERY STYLE ---- */

  // The check that says no binding was lost in the move: for each style on
  // each page, open the tab each group lives in and confirm the group is
  // drawn there. A group reachable from no tab is a dead control.
  for (const [name, url] of Object.entries(PAGES)) {
    const p = await open(url);
    const styles = await p.evaluate(() => window.__carousel.styles
      ? window.__carousel.styles.map((s) => s.key)
      : ['headline', 'quote', 'text', 'meme']);
    let orphans = [];
    for (const st of styles) {
      await setStyle(p, st);
      const want = await p.evaluate(() => {
        const col = document.querySelector('.card-tools');
        return [...col.querySelectorAll('.control-group')].filter((g) => {
          const pn = g.closest('.tool-panel');
          return !g.hidden && !(pn && pn.hidden);
        }).map((g) => [[...g.classList].find((c) => c.startsWith('ctl-')),
                       g.getAttribute('data-tab')]);
      });
      for (const [cls, tab] of want) {
        if (!tab) { orphans.push(`${st}:${cls}:no data-tab`); continue; }
        await p.click(`#toolsTabs [data-tab="${tab}"]`);
        await p.waitForTimeout(120);
        const seen = await drawnRows(p);
        if (!seen.includes(cls)) orphans.push(`${st}:${cls}`);
      }
    }
    ok(!orphans.length,
       `${name}: every control of every style is reachable from its tab`
       + (orphans.length ? ` -> ${orphans.join(', ')}` : ` (${styles.length} styles)`));
    await p.close();
  }

  /* ---- 12. THE DESIGN SYSTEM WAS NOT EDITED ---- */

  // The decision was "inspector only", and that is a promise about seven
  // pages this suite does not open -- so it is read off the file. If the
  // uppercase label, the native checkbox or the 18px swatch is ever moved
  // into the shared primitives, that is a decision to take deliberately
  // and this is where it gets noticed.
  const probe = await ctx.newPage();
  const tb = await (await probe.request.get(`${BASE}/assets/toolbox.css`)).text();
  ok(/\.control-label\s*\{[^}]*text-transform:\s*uppercase/.test(tb),
     'assets/toolbox.css still sets uppercase labels for every other tool');
  ok(!/is-inspector|tools-tabs/.test(tb),
     'and knows nothing about the inspector');
  // Food shares the stylesheet and must be untouched by any of it.
  const food = await ctx.newPage();
  food.on('pageerror', (e) => errs.push('food: ' + e.message));
  await food.goto(`${BASE}/social-templates/food/index.html`, { waitUntil: 'networkidle' });
  await food.waitForFunction(() => window.__carousel, { timeout: 25000 });
  await food.waitForTimeout(1200);
  const f = await food.evaluate(() => ({
    title: document.getElementById('toolsTitle').textContent.trim(),
    tabs: !!document.getElementById('toolsTabs'),
    inspector: document.querySelector('.card-tools').classList.contains('is-inspector'),
    w: Math.round(document.querySelector('.card-tools').getBoundingClientRect().width),
    card: (() => { const r = document.querySelector('.card-stage').getBoundingClientRect();
                   return Math.round(r.width) + 'x' + Math.round(r.height); })(),
  }));
  // NOT "keeps the grid": Food's own style.css has always overridden the
  // slot to a flex column of its own, measured here rather than assumed --
  // the first draft of this check asserted `grid` and was wrong about the
  // page it was defending. What matters is that NOTHING of the inspector
  // reaches it: no class, no tab strip, its own dynamic title, its own
  // 420px column.
  ok(!f.tabs && !f.inspector && f.title === 'Headline controls' && f.w === 420,
     `TODAY Food is untouched -> "${f.title}", ${f.w}px, no tabs, no inspector class`);
  ok(f.card === '480x600', `and its card is unmoved -> ${f.card}`);
  await food.close();
  await probe.close();

  ok(!errs.length, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
