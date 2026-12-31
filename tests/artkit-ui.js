// THE ARTKIT INTERFACE -- the shell, the template library and the global
// search. This file is about how people FIND tools; it asserts nothing about
// what the tools DRAW, which is the point of keeping the two apart. The
// recorded canvas and export hashes are checked where they always were, in
// tests/card-invariants.js, tests/food-card.js and tests/franchises.js.
//
// The numbers here are the ones measured off the three supplied 1672x941
// references and recorded in CLAUDE.md. Where the references disagree with
// themselves -- their grids drift, their tints drift -- the refinement is
// asserted and the reference reading is recorded beside it.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const BASE = process.env.BASE || 'http://localhost:8000';

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const PAGES = {
  home: '/index.html',
  today: '/editorial-templates/index.html',
  social: '/social-templates/index.html',
  start: '/start-today/index.html',
  help: '/help/index.html',
};

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1672, height: 941 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL|favicon/.test(m.text())) {
      errs.push('CON: ' + m.text());
    }
  });

  const open = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.body.dataset.shell === 'ready');
    await page.waitForTimeout(140);
  };

  /* ---------------- THE REGISTRY IS THE ONE SOURCE ---------------- */

  await open(PAGES.home);

  // EVERY DESTINATION RESOLVES. This is the check that matters most in a
  // redesign of navigation: a card that looks right and 404s is worse than
  // no card. Each href is fetched from the page's own origin, so a wrong
  // prefix shows up as a 404 rather than as a link nobody clicked.
  const hrefs = await page.evaluate(() => window.ArtkitRegistry.templates
    .filter((t) => t.href)
    .map((t) => ({ id: t.id, href: t.href })));
  // Twelve: three live category cards on the home page, four on TODAY.com,
  // four on Social and the Challenge Calendar under Start TODAY.
  ok(hrefs.length === 12,
     `the registry holds twelve built destinations -> ${hrefs.length}`);
  let bad = [];
  for (const h of hrefs) {
    const res = await page.request.get(BASE + '/' + h.href);
    if (!res.ok()) bad.push(`${h.id} -> ${h.href} (${res.status()})`);
  }
  ok(!bad.length, `every template destination resolves${bad.length ? ' -> ' + bad.join(', ') : ''}`);

  // AND FROM EVERY DEPTH. The hrefs are stored root-relative and each page
  // declares its own prefix, because GitHub Pages serves this repository
  // under a project subpath -- an absolute path would resolve to the user
  // site's root and 404. A page two directories down is the case that
  // catches a prefix bug.
  const depths = [];
  for (const [key, path] of Object.entries(PAGES)) {
    await open(path);
    const links = await page.$$eval('.ui-card[href], .ui-nav-item[href]',
      (ns) => ns.map((n) => n.getAttribute('href')));
    const absolute = links.filter((h) => h.startsWith('/'));
    const resolved = await page.$$eval('.ui-card[href]', (ns) => ns.map((n) => n.href));
    depths.push({ key, count: links.length, absolute: absolute.length, resolved });
  }
  ok(depths.every((d) => d.absolute === 0),
     'no link is absolute, so the project subpath cannot break them');
  let unreachable = [];
  for (const d of depths) {
    for (const url of d.resolved) {
      const res = await page.request.get(url);
      if (!res.ok()) unreachable.push(`${d.key}: ${url} (${res.status()})`);
    }
  }
  ok(!unreachable.length,
     `every card resolves from every depth${unreachable.length ? ' -> ' + unreachable.join(', ') : ''}`);

  /* ---------------- THE SHELL ---------------- */

  for (const [key, path] of Object.entries(PAGES)) {
    await open(path);
    const state = await page.evaluate(() => ({
      header: !!document.querySelector('.ui-header'),
      side: !!document.querySelector('.ui-side'),
      search: !!document.querySelector('#templateSearch'),
      help: !!document.querySelector('.ui-side-foot .ui-nav-item'),
      active: [...document.querySelectorAll('.ui-nav-item.is-active')]
        .map((n) => n.textContent.trim()),
      heading: document.querySelector('.ui-title').textContent,
      h1: document.querySelector('h1') ? document.querySelector('h1').className : null,
      // THE BACK CONTROL IS THE WORKSPACES' and must not appear here. A
      // library page's sidebar already says where you are and its
      // breadcrumbs already lead up, so a back icon would be a third way to
      // go nowhere new.
      back: !!document.querySelector('.app-back') || !!document.getElementById('appBack'),
    }));
    ok(state.header && state.side && state.search && state.help,
       `${key}: the shell is header, sidebar, search and Help`);
    ok(state.active.length === 1,
       `${key}: exactly one section is marked current -> ${state.active.join(', ') || '(none)'}`);
    ok(state.h1 === 'ui-brand',
       `${key}: the lockup is the page's heading -> ${state.h1}`);
    ok(!state.back,
       `${key}: no back control on a library page -> ${state.back ? 'ONE IS THERE' : 'none'}`);
  }

  // THE ACTIVE SECTION IS THE PAGE'S OWN, which is what the sidebar is for.
  const marks = {};
  for (const [key, path] of Object.entries(PAGES)) {
    await open(path);
    marks[key] = await page.$eval('.ui-nav-item.is-active', (n) => n.textContent.trim());
  }
  ok(marks.home === 'Home' && marks.today === 'TODAY.com'
     && marks.social === 'Social' && marks.start === 'Start TODAY'
     && marks.help === 'Help',
     `each page marks its own section -> ${JSON.stringify(marks)}`);

  /* ---------------- BREADCRUMBS ---------------- */

  await open(PAGES.home);
  ok(!(await page.$('.ui-crumbs')),
     'the home page has no breadcrumb, being the thing a crumb would name');

  await open(PAGES.social);
  const crumb = await page.evaluate(() => {
    const n = document.querySelector('.ui-crumbs');
    return {
      text: n.textContent.replace(/\s+/g, ' ').trim(),
      up: n.querySelector('a') ? n.querySelector('a').getAttribute('href') : null,
      current: n.querySelector('[aria-current]')
        ? n.querySelector('[aria-current]').textContent : null,
    };
  });
  ok(crumb.text === 'Template library / Social',
     `the Social page's crumb reads the brief's own trail -> "${crumb.text}"`);
  ok(crumb.current === 'Social', `and marks where you are -> ${crumb.current}`);
  // IT LEADS WHERE IT SAYS: followed, the parent crumb is the home page.
  await page.click('.ui-crumbs a');
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  const landed = await page.evaluate(() => ({
    section: document.body.dataset.section,
    title: document.querySelector('.ui-title').textContent,
  }));
  ok(landed.section === 'home' && landed.title === 'Template library',
     `and following it lands on the library -> ${landed.title}`);

  /* ---------------- THE GRID ---------------- */

  // TWO COLUMNS WHERE THERE ARE FOUR CARDS AND THREE WHERE THERE ARE SIX,
  // with EQUAL columns and one gutter. The references' own grids drift --
  // 656/684 on the two-column pages and 438/448/454 on the three-column one
  // -- and equal columns at a 24px gutter is the refinement: 3x438 + 2x24
  // is 1362 against the 1363 measured.
  const gridOf = () => page.evaluate(() => {
    const grid = document.querySelector('.ui-grid');
    const cs = getComputedStyle(grid);
    const cards = [...document.querySelectorAll('.ui-card')]
      .map((c) => Math.round(c.getBoundingClientRect().width));
    return {
      cols: cs.gridTemplateColumns.split(' ').length,
      gap: Math.round(parseFloat(cs.columnGap)),
      widths: [...new Set(cards)],
      heights: [...new Set([...document.querySelectorAll('.ui-card')]
        .map((c) => Math.round(c.getBoundingClientRect().height)))],
      n: cards.length,
    };
  });

  await open(PAGES.home);
  const gh = await gridOf();
  ok(gh.n === 4 && gh.cols === 2 && gh.gap === 24,
     `home: four cards in two columns at a ${gh.gap}px gutter`);
  ok(gh.widths.length === 1,
     `and the columns are equal -> ${gh.widths.join(', ')}px`);

  await open(PAGES.today);
  const gt = await gridOf();
  ok(gt.n === 4 && gt.cols === 2 && gt.widths.length === 1,
     `TODAY.com: four cards, two equal columns -> ${gt.widths.join(', ')}px`);

  await open(PAGES.social);
  const gs = await gridOf();
  ok(gs.n === 6 && gs.cols === 3 && gs.gap === 24,
     `Social: six cards in three columns at a ${gs.gap}px gutter`);
  ok(gs.widths.length === 1,
     `and those columns are equal too -> ${gs.widths.join(', ')}px`);
  ok(gs.heights.length === 1,
     `every card in a row is the same height -> ${gs.heights.join(', ')}px`);

  // A LONGER TITLE WRAPS ON WHOLE WORDS. It broke INSIDE the word at first
  // -- "Sheinel/le", "Franchi/ses" -- because a three-column card's text
  // column was being given a two-column card's padding and illustration.
  await open(PAGES.social);
  const wraps = await page.evaluate(() => {
    const out = [];
    for (const t of document.querySelectorAll('.ui-card-title')) {
      const r = new Range();
      r.selectNodeContents(t);
      // One client rect per line box; a word broken across two of them shows
      // up as a line whose text does not end on a word boundary, so instead
      // we measure that no line box is wider than the box it sits in.
      const rects = [...r.getClientRects()];
      const box = t.getBoundingClientRect();
      out.push({ name: t.textContent, lines: rects.length,
                 over: rects.some((x) => x.width > box.width + 1) });
    }
    return out;
  });
  ok(!wraps.some((w) => w.over),
     'no card title overflows its own column');
  const hyphenated = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.ui-card-title')).hyphens);
  ok(hyphenated !== 'auto', `and nothing is hyphenated -> hyphens: ${hyphenated}`);

  /* ---------------- COMING SOON ---------------- */

  // THE MECHANISM, not the look: a template that is announced but not built
  // carries NO HREF AT ALL, so there is nothing to click, nothing for Tab to
  // reach, nothing to open in a new tab and nothing to drag to the address
  // bar -- with no JavaScript and no empty page invented to link to. That is
  // the rule the old landing tiles followed and it survives the redesign.
  await open(PAGES.social);
  const soon = await page.evaluate(() => [...document.querySelectorAll('.ui-card.is-soon')]
    .map((n) => ({
      name: n.querySelector('.ui-card-title').textContent,
      tag: n.tagName,
      href: n.getAttribute('href'),
      says: !!n.querySelector('.ui-card-soon'),
      arrow: !!n.querySelector('.ui-card-arrow'),
      disabled: n.getAttribute('aria-disabled'),
    })));
  ok(soon.length === 2, `Social holds two Coming soon cards -> ${soon.map((s) => s.name).join(', ')}`);
  ok(soon.every((s) => s.tag === 'SPAN' && s.href === null),
     'and neither is an anchor, so neither can be opened');
  ok(soon.every((s) => s.says && !s.arrow),
     'each says Coming soon and carries no arrow');
  // AND NOTHING FOCUSABLE: Tab must not land on a card that does nothing.
  const focusables = await page.evaluate(() =>
    [...document.querySelectorAll('.ui-card.is-soon')]
      .filter((n) => n.tabIndex >= 0).length);
  ok(focusables === 0, 'and the keyboard cannot reach them either');

  const soonNav = await page.evaluate(() => {
    const n = [...document.querySelectorAll('.ui-nav-item.is-soon')][0];
    return n ? { tag: n.tagName, href: n.getAttribute('href'), name: n.textContent.trim() } : null;
  });
  ok(soonNav && soonNav.tag === 'SPAN' && soonNav.href === null,
     `a section with no tool is the same mechanism -> ${soonNav && soonNav.name}`);

  /* ---------------- SEARCH ---------------- */

  await open(PAGES.home);
  const type = async (q) => {
    await page.fill('#templateSearch', q);
    await page.waitForTimeout(160);
    return page.evaluate(() => [...document.querySelectorAll('.ui-result')].map((r) => ({
      name: r.querySelector('.ui-result-name').textContent,
      where: r.querySelector('.ui-result-where').textContent,
      href: r.getAttribute('href'),
      soon: r.classList.contains('is-soon'),
    })));
  };

  // THE BRIEF'S OWN TWO EXAMPLES, which is why they are the first checks.
  const recipe = await type('recipe');
  ok(recipe.length && recipe[0].name === 'TODAY Food',
     `"recipe" finds the Food templates -> ${recipe.map((r) => r.name).join(', ')}`);
  const cb = await type('Commercial Break');
  ok(cb.length && cb[0].name === 'Franchises',
     `"Commercial Break" finds the franchise that holds it -> ${cb[0].name}`);

  // NAME, BRAND, CATEGORY AND KEYWORD all reach something.
  const byName = await type('trivia');
  ok(byName.length && byName[0].name === 'Trivia template',
     `a template name -> ${byName[0].name}`);
  const byBrand = await type('jenna');
  ok(byBrand.some((r) => r.name === 'Jenna & Sheinelle'),
     `a brand -> ${byBrand.map((r) => r.name).join(', ')}`);
  const byCategory = await type('social');
  ok(byCategory.length > 0, `a category -> ${byCategory.map((r) => r.name).join(', ')}`);
  const byKeyword = await type('carousel');
  ok(byKeyword.some((r) => r.name === 'TODAY'),
     `and a word people actually type -> ${byKeyword.map((r) => r.name).join(', ')}`);

  // EVERY RESULT SAYS WHERE IT LIVES, which is what makes a name like TODAY
  // answerable -- there is a TODAY on the Social shelf and a TODAY.com
  // section, and the line under the name is what tells them apart.
  ok(byKeyword.every((r) => r.where && r.where.length),
     'every result names its category');

  // A COMING SOON TEMPLATE MAY APPEAR AND CANNOT BE OPENED.
  const soonHit = await type('read with jenna');
  ok(soonHit.length === 1 && soonHit[0].soon && soonHit[0].href === null,
     `a Coming soon template is listed and has no destination -> ${soonHit[0] && soonHit[0].name}`);

  // A USEFUL NO-RESULTS STATE that names the query back.
  await page.fill('#templateSearch', 'xyzzy');
  await page.waitForTimeout(160);
  const none = await page.evaluate(() => {
    const n = document.querySelector('.ui-no-results');
    return n ? n.textContent : null;
  });
  ok(none && /xyzzy/.test(none), `and a no-results state that names the query -> "${none}"`);

  // KEYBOARD: arrows move the highlight, Enter opens, Escape clears.
  await page.fill('#templateSearch', 'template');
  await page.waitForTimeout(160);
  await page.focus('#templateSearch');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const active = await page.evaluate(() => {
    const n = document.querySelector('.ui-result.is-active');
    return n ? { name: n.querySelector('.ui-result-name').textContent,
                 selected: n.getAttribute('aria-selected') } : null;
  });
  ok(active && active.selected === 'true',
     `the arrows move a highlight -> ${active && active.name}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  const cleared = await page.$eval('#templateSearch', (n) => n.value);
  ok(cleared === '', 'Escape clears the field');

  // THE CLEAR BUTTON exists only while there is something to clear.
  const clearShown = async () => page.evaluate(() =>
    getComputedStyle(document.querySelector('.ui-search-clear')).display);
  ok(await clearShown() === 'none', 'the clear button is absent on an empty field');
  await page.fill('#templateSearch', 'word');
  await page.waitForTimeout(140);
  ok(await clearShown() !== 'none', 'and appears once there is a query');
  await page.click('.ui-search-clear');
  await page.waitForTimeout(140);
  ok(await page.$eval('#templateSearch', (n) => n.value) === '', 'and clears it');

  // ENTER OPENS THE FIRST RESULT, which is what someone who typed a name and
  // hit return meant.
  await page.fill('#templateSearch', 'split image');
  await page.waitForTimeout(160);
  await page.focus('#templateSearch');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  ok(/split-image/.test(page.url()), `Enter opens the first result -> ${page.url()}`);

  /* ---------------- FOCUS AND ACCESSIBILITY ---------------- */

  await open(PAGES.social);
  const ring = await page.evaluate(() => {
    const card = document.querySelector('.ui-card[href]');
    card.focus();
    const cs = getComputedStyle(card);
    return { w: cs.outlineWidth, style: cs.outlineStyle,
             isFocused: document.activeElement === card };
  });
  ok(ring.isFocused && ring.style !== 'none' && parseFloat(ring.w) >= 2,
     `a focused card shows a ring -> ${ring.w} ${ring.style}`);

  const labels = await page.evaluate(() => ({
    nav: document.querySelector('.ui-side').getAttribute('aria-label'),
    crumbs: document.querySelector('.ui-crumbs').getAttribute('aria-label'),
    search: document.querySelector('#templateSearch').getAttribute('aria-label'),
    alt: document.querySelector('.ui-brand img').getAttribute('alt'),
  }));
  ok(labels.nav && labels.crumbs && labels.search && labels.alt === 'TODAY Artkit',
     `the landmarks are labelled -> ${JSON.stringify(labels)}`);

  /* ---------------- RESPONSIVE ---------------- */

  // THE INTERFACE IS NOT SHRUNK TO FIT: the grid drops a column and the
  // sidebar keeps its labels. What is asserted at each width is that nothing
  // overlaps, nothing is clipped, the page does not scroll sideways and NO
  // NAME BREAKS INSIDE A WORD -- the last of those is the fault that lived
  // at 1440 and 1280 unseen, because the title column was whatever the
  // drawing left over and nothing measured it below 1672.
  const sizes = [[1680, 950], [1600, 950], [1560, 940], [1440, 900],
                 [1380, 880], [1280, 800], [1152, 720], [820, 900]];
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await open(PAGES.social);
    const m = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.ui-card')];
      const boxes = cards.map((c) => c.getBoundingClientRect());
      // EVERY TITLE STAYS INSIDE ITS CARD AND CLEAR OF ITS ILLUSTRATION.
      // Both halves are needed: the first is the box overrunning, the
      // second is the fault that broke names mid-word when a three-column
      // card was given a two-column card's padding and drawing.
      let collide = false;
      // A TITLE SETS ON WHOLE WORDS. More line boxes than the name has
      // words means the browser broke inside one, which is what
      // `--ui-title-min` exists to prevent at every width.
      let midWord = null;
      for (const c of cards) {
        const t = c.querySelector('.ui-card-title');
        const rg = document.createRange();
        rg.selectNodeContents(t);
        const lines = [...rg.getClientRects()].length;
        const words = t.textContent.trim().split(/\s+/).length;
        if (lines > words) midWord = `"${t.textContent}" ${lines}/${words}`;
      }
      for (const c of cards) {
        const t = c.querySelector('.ui-card-title').getBoundingClientRect();
        const b = c.getBoundingClientRect();
        if (t.right > b.right + 1 || t.left < b.left - 1) collide = true;
        const a = c.querySelector('.ui-card-art');
        if (a) {
          const r = a.getBoundingClientRect();
          if (t.right > r.left + 1) collide = true;
        }
      }
      const side = document.querySelector('.ui-side').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        collide,
        midWord,
        sideW: Math.round(side.width),
        navClipped: [...document.querySelectorAll('.ui-nav-item')]
          .some((n) => n.getBoundingClientRect().right > side.right + 1),
        // EVERY DESTINATION IS STILL NAMED. The sidebar used to hide its
        // labels below 1180 and show a rail of icons instead; with the
        // icons gone that rail would be an empty strip, so the labels stay
        // at every width and this is what says so.
        labelled: [...document.querySelectorAll('.ui-nav-item')]
          .every((n) => {
            const l = n.querySelector('.ui-nav-label');
            return l && l.textContent.trim()
                   && getComputedStyle(l).display !== 'none';
          }),
        navItems: document.querySelectorAll('.ui-nav-item').length,
        cols: new Set(boxes.map((b) => Math.round(b.left))).size,
        // THE LOCKUP MUST NOT BE CLIPPED. It is one piece of artwork at
        // 7.25:1, and squeezing its column to the old 76px icon rail cut
        // half of "ARTKIT" off -- found on screen, not by a check, which is
        // why this one is here. Its box has to sit wholly inside the
        // header's. The rail is gone but the narrow sidebar at 820 is the
        // same hazard, so the check covers that width too.
        logo: (() => {
          const img = document.querySelector('.ui-brand img');
          const head = document.querySelector('.ui-header').getBoundingClientRect();
          const b = img.getBoundingClientRect();
          return {
            whole: b.left >= head.left - 0.5 && b.right <= head.right + 0.5
                   && b.width > 90,
            w: Math.round(b.width), h: Math.round(b.height),
            // and drawn at the artwork's own proportions
            ratio: +(b.width / b.height).toFixed(2),
          };
        })(),
      };
    });
    ok(m.logo.whole && Math.abs(m.logo.ratio - 7.25) < 0.1,
       `${w}: the lockup is whole and at its own proportions -> `
       + `${m.logo.w}x${m.logo.h}, ${m.logo.ratio}:1`);
    ok(!m.overflowX && !m.collide && !m.navClipped && !m.midWord,
       `${w}x${h}: no sideways scroll, no title over its card's edge, no`
       + ` clipped nav, every name on whole words (sidebar ${m.sideW}px,`
       + ` ${m.cols} columns)${m.midWord ? ' -> broke ' + m.midWord : ''}`);
    ok(m.labelled && m.navItems === 6,
       `${w}: all ${m.navItems} destinations keep their labels`);
  }
  await page.setViewportSize({ width: 1672, height: 941 });

  /* ---------------- THE SUPPLIED ILLUSTRATIONS ---------------- */

  // THE DRAWINGS ARE SUPPLIED ARTWORK in assets/artkit/illustrations/, one
  // SVG per template, and what is asserted is that each one actually
  // ARRIVES: a card's <img> that 404s renders as nothing and looks exactly
  // like the interim state this replaced, so a name mismatch between the
  // registry and the folder has to fail here.
  //
  // THE SIDEBAR ICONS ARE STILL OUT, by request, so no nav item carries an
  // SVG. Each section keeps its `icon` field, which is the slot they come
  // back to.
  const artFaults = [];
  for (const [key, path] of Object.entries(PAGES)) {
    const missed = [];
    page.on('response', (r) => {
      // 304 is a hit on a file the browser already holds, which is a
      // SERVED drawing and not a missing one.
      if (/illustrations\//.test(r.url()) && ![200, 304].includes(r.status())) {
        missed.push(`${r.url().split('/').pop()} ${r.status()}`);
      }
    });
    await open(path);
    const found = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.ui-card')];
      const arts = [...document.querySelectorAll('.ui-card-art')];
      return {
        cards: cards.length,
        arts: arts.length,
        // A RECORD WITH NO `art` RENDERS NO IMAGE AT ALL, never a broken
        // one. NO RECORD EXERCISES THAT TODAY -- the resupplied set carries
        // a fifteenth file and the Challenge calendar has its drawing -- and
        // `cardFor()` keeps its guard all the same, for the next template
        // announced before its artwork exists.
        broken: arts.filter((a) => !a.complete || a.naturalWidth === 0).length,
        // and each is drawn at the artwork's own 6:5, never stretched
        skewed: arts.filter((a) => {
          const r = a.getBoundingClientRect();
          return Math.abs(r.width / r.height - 240 / 200) > 0.02;
        }).length,
        navSvg: document.querySelectorAll('.ui-nav-item svg').length,
      };
    });
    if (found.broken) artFaults.push(`${key}: ${found.broken} did not load`);
    if (found.skewed) artFaults.push(`${key}: ${found.skewed} drawn off-aspect`);
    if (found.navSvg) artFaults.push(`${key}: ${found.navSvg} nav icons`);
    if (missed.length) artFaults.push(`${key}: ${missed.join(', ')}`);
    page.removeAllListeners('response');
  }
  ok(!artFaults.length,
     `every card illustration loads at its own aspect and no nav item`
     + ` carries an icon${artFaults.length ? ' -> ' + artFaults.join('; ') : ''}`);

  // ASSERTED BY COUNTING rather than by naming a record, which is why
  // adding the Challenge calendar's drawing needed no edit here: the
  // numbers simply became equal. A card either carries its drawing or
  // carries no image at all, and never a broken one.
  await open(PAGES.start);
  const gap = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.ui-card')];
    return {
      cards: cards.length,
      imgs: document.querySelectorAll('.ui-card img').length,
      arts: document.querySelectorAll('.ui-card-art').length,
    };
  });
  ok(gap.imgs === gap.arts && gap.arts <= gap.cards,
     `a template with no illustration carries no image -> ${gap.arts} drawings`
     + ` on ${gap.cards} cards, ${gap.imgs} images in all`);

  // AND A SEARCH RESULT CARRIES ITS THUMBNAIL beside the tinted swatch,
  // which is the colour cue that ties a result to its card. The swatch is
  // unconditional and the thumbnail is not, for the same reason as above.
  await open(PAGES.home);
  await page.fill('#templateSearch', 'today');
  await page.waitForTimeout(170);
  const result = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ui-result')];
    const swatches = rows.map((r) => r.querySelector('.ui-result-art'));
    const first = swatches[0];
    return {
      rows: rows.length,
      swatches: swatches.filter(Boolean).length,
      thumbs: rows.filter((r) => r.querySelector('img')).length,
      broken: rows.filter((r) => {
        const i = r.querySelector('img');
        return i && (!i.complete || i.naturalWidth === 0);
      }).length,
      tinted: first ? getComputedStyle(first).backgroundColor : null,
    };
  });
  ok(result.rows > 0 && result.swatches === result.rows && result.thumbs > 0
     && result.broken === 0 && result.tinted !== 'rgba(0, 0, 0, 0)',
     `a search result keeps its tinted swatch and carries its thumbnail -> `
     + `${result.rows} rows, ${result.thumbs} thumbnails, swatch ${result.tinted}`);

  // THE DRAWINGS ARE FLAT SVG and nothing else: no script, no external
  // reference and no embedded raster, which is what makes them safe to
  // serve from the interface at all.
  const artFiles = fs.readdirSync(path.join(ROOT, 'assets/artkit/illustrations'))
    .filter((f) => f.endsWith('.svg'));
  const unsafe = artFiles.filter((f) => {
    const svg = fs.readFileSync(path.join(ROOT, 'assets/artkit/illustrations', f), 'utf8');
    return /<script|xlink:href|data:image|<image\b|href\s*=\s*["']https?:/i.test(svg);
  });
  ok(artFiles.length > 0 && !unsafe.length,
     `all ${artFiles.length} illustrations are flat SVG`
     + `${unsafe.length ? ' -> ' + unsafe.join(', ') : ''}`);

  /* ---------------- THE CARD'S OWN GRID ---------------- */

  // TITLES SHARE A STARTING POSITION AND ARROWS SHARE AN ANCHOR, whatever
  // the line count -- which is the whole of the refinement brief's layout
  // section and is true BY CONSTRUCTION rather than by a number: the text
  // column is a three-row grid (title / spacer / mark) inside a card that
  // STRETCHES rather than centres, so both are measured from the card's own
  // padding box. Before this, `align-items: center` centred the text column
  // as a block and the TODAY.com row's two titles started 25.9px apart.
  //
  // The rows checked deliberately MIX line counts: Social runs one- and
  // two-line names, Start TODAY a three-line one.
  await page.setViewportSize({ width: 1672, height: 941 });
  const gridFaults = [];
  for (const [key, path] of Object.entries(PAGES)) {
    if (key === 'help') continue;
    await open(path);
    const g = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.ui-card')];
      const rows = cards.map((c) => {
        const b = c.getBoundingClientRect();
        const t = c.querySelector('.ui-card-title');
        const tb = t.getBoundingClientRect();
        const mark = c.querySelector('.ui-card-arrow')
                  || c.querySelector('.ui-card-soon');
        const mb = mark ? mark.getBoundingClientRect() : null;
        const art = c.querySelector('.ui-card-art');
        const ab = art ? art.getBoundingClientRect() : null;
        return {
          lines: Math.round(tb.height
            / parseFloat(getComputedStyle(t).lineHeight)),
          titleTop: +(tb.top - b.top).toFixed(1),
          markFoot: mb ? +(b.bottom - mb.bottom).toFixed(1) : null,
          // the illustration's centre against the card's own
          artOff: ab ? +((ab.top + ab.bottom) / 2 - (b.top + b.bottom) / 2)
            .toFixed(1) : null,
          radius: parseFloat(getComputedStyle(c).borderTopLeftRadius),
          size: parseFloat(getComputedStyle(t).fontSize),
        };
      });
      return { rows, three: !!document.querySelector('.ui-grid.is-three') };
    });
    const spread = (xs) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
    const tops = g.rows.map((r) => r.titleTop);
    const feet = g.rows.map((r) => r.markFoot).filter((v) => v !== null);
    const offs = g.rows.map((r) => r.artOff).filter((v) => v !== null);
    const mixed = new Set(g.rows.map((r) => r.lines)).size > 1;
    if (spread(tops) > 0.6) gridFaults.push(`${key}: titles start ${spread(tops).toFixed(1)}px apart`);
    if (spread(feet) > 1.6) gridFaults.push(`${key}: marks anchored ${spread(feet).toFixed(1)}px apart`);
    if (offs.some((v) => Math.abs(v) > 0.6)) gridFaults.push(`${key}: a drawing is off centre`);
    if (g.rows.some((r) => Math.abs(r.radius - 16) > 0.5)) gridFaults.push(`${key}: radius is not 16`);
    const want = g.three ? 32 : 42;
    if (g.rows.some((r) => Math.abs(r.size - want) > 0.5)) gridFaults.push(`${key}: title is not ${want}px`);
    // The two pages that mix line counts are the ones that prove the point;
    // say so if a change ever leaves every title on one line.
    if ((key === 'social' || key === 'today') && !mixed) {
      gridFaults.push(`${key}: no longer mixes title line counts, so it no`
        + ` longer tests the anchor`);
    }
  }
  ok(!gridFaults.length,
     `every title starts and every arrow anchors on the card's own padding`
     + ` box, the drawings are centred, radius 16, titles 42/32`
     + `${gridFaults.length ? ' -> ' + gridFaults.join('; ') : ''}`);

  /* ---------------- THE ILLUSTRATION CONTRACT ---------------- */

  // READ OFF THE FILES, not off the page, because this is what stops the
  // NEXT drawing drifting from the set. The supplied artwork is one 240x200
  // stage, upright with no transform of any kind, one outline colour at one
  // width, and fills drawn only from the recorded palette.
  const ART_DIR = path.join(ROOT, 'assets', 'artkit', 'illustrations');
  const PALETTE = ['#FFF9EF', '#F5C44D', '#49A978', '#F56A35', '#9870C5',
                   '#ED796C', '#48B4D6'];
  // `fill="none"` is an instruction, not a colour: a path drawn as lines.
  const inPalette = (v) => v === 'none' || PALETTE.includes(v.toUpperCase());
  const STROKE = '#363B43';
  const WIDTH = '4.5';
  const svgs = fs.readdirSync(ART_DIR).filter((f) => f.endsWith('.svg')).sort();
  const artFile = [];
  for (const f of svgs) {
    const src = fs.readFileSync(path.join(ART_DIR, f), 'utf8');
    if (!/viewBox="0 0 240 200"/.test(src)) artFile.push(`${f}: not a 240x200 stage`);
    if (/\btransform\s*=/.test(src)) artFile.push(`${f}: carries a transform`);
    const strokes = [...src.matchAll(/stroke="([^"]+)"/g)].map((m) => m[1]);
    const bad = strokes.filter((v) => v.toUpperCase() !== STROKE && !inPalette(v));
    if (bad.length) artFile.push(`${f}: stroke ${[...new Set(bad)].join(',')}`);
    const widths = [...new Set([...src.matchAll(/stroke-width="([^"]+)"/g)].map((m) => m[1]))];
    if (widths.length !== 1 || widths[0] !== WIDTH) {
      artFile.push(`${f}: stroke-width ${widths.join(',') || 'missing'}`);
    }
    const fills = [...new Set([...src.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]))];
    const odd = fills.filter((v) => !inPalette(v));
    if (odd.length) artFile.push(`${f}: fill ${odd.join(',')}`);
    if (/<script|xlink:href|<image|<foreignObject/i.test(src)) artFile.push(`${f}: external or scripted content`);
  }
  // And the count matches the records that name one, which is what catches a
  // name mismatch between the registry and the folder -- a fault that
  // renders as nothing at all and looks exactly like a missing drawing.
  const named = await page.evaluate(() =>
    window.ArtkitRegistry.templates.filter((t) => t.art).length);
  if (svgs.length !== named) {
    artFile.push(`${svgs.length} files against ${named} records naming one`);
  }
  ok(!artFile.length,
     `all ${svgs.length} illustrations keep the contract: one 240x200 stage,`
     + ` no transform, ${STROKE} at ${WIDTH}, fills from the palette`
     + `${artFile.length ? ' -> ' + artFile.join('; ') : ''}`);

  /* ---------------- THE INTERFACE IS NOT THE GRAPHICS ---------------- */

  // THE TWO DESIGN SYSTEMS STAY APART, which is the rule this whole redesign
  // rests on: shell.css must never be loaded by a page that draws a card,
  // and the engines' own stylesheet must never be loaded by a library page.
  // Written out, that is one grep each way.
  const pagesToCheck = [
    ['/social-templates/social-card/index.html', true],
    ['/social-templates/food/index.html', true],
    ['/social-templates/franchises/index.html', true],
    ['/split-image/index.html', true],
    ['/index.html', false],
    ['/social-templates/index.html', false],
    ['/help/index.html', false],
  ];
  let leaks = [];
  for (const [path, isWorkspace] of pagesToCheck) {
    const html = await (await page.request.get(BASE + path)).text();
    const hasShell = /artkit\/shell\.css/.test(html);
    const hasToolbox = /toolbox\.css/.test(html);
    if (isWorkspace && hasShell) leaks.push(`${path} loads the library's stylesheet`);
    if (!isWorkspace && hasToolbox) leaks.push(`${path} loads the workspace stylesheet`);
  }
  ok(!leaks.length,
     `the library's styles and the workspaces' stay apart${leaks.length ? ' -> ' + leaks.join('; ') : ''}`);

  ok(!errs.length, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
