// The landing pages: the names the team sees, the links that must keep
// working, and the three templates that are announced but not built.
//
// The placeholders are the part worth a committed test. "Do not allow users
// to open or enter these sections" is a requirement that regresses silently
// -- someone wraps a tile in an <a> to make the hover work again and the
// page starts promising a template that does not exist. So this checks the
// mechanism rather than the appearance: no href, no anchor ancestor, no Tab
// stop, and a click that goes nowhere.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

// A tile's label is written with a <br>, which contributes no character to
// textContent -- "TODAY<br>Food" reads "TODAYFood". The break is a line in
// the design, a space in the name.
const LABEL = `(el) => el.innerHTML.replace(/<br\\s*\\/?>/g, ' ')
  .replace(/&amp;/g, '&').replace(/\\s+/g, ' ').trim()`;

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  // The Jenna & Sheinelle page -- which this suite opens now, for the back
  // control's own shelf check -- loads its faces from an Adobe Fonts kit, the
  // one thing in this repository that is not self-hosted. A sandbox with no
  // route to it logs a tunnel failure that is about the network and not about
  // the page, so it is filtered here exactly as nine other suites filter it.
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('CON: ' + m.text());
  });

  const open = async (u) => {
    await page.goto(BASE + u, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
  };

  /* ---- the Social library ---- */

  // THE PAGE IS THE APPLICATION SHELL NOW, built from the registry, and the
  // tiles are illustrated cards -- so the selectors here moved with it. What
  // did NOT move is the requirement this file exists for: a template that is
  // announced but not built must have no way in. The mechanism is the same
  // one the tiles used, which is why the checks below read almost as they
  // did. The grid, the search and the breadcrumbs are tests/artkit-ui.js's.

  await open('/social-templates/index.html');
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  const tiles = await page.evaluate(() => {
    return [...document.querySelectorAll('.ui-grid > li')].map((li) => {
      const t = li.querySelector('.ui-card');
      const cs = getComputedStyle(t);
      const r = t.getBoundingClientRect();
      const note = li.querySelector('.ui-card-soon');
      const name = li.querySelector('.ui-card-title');
      return {
        tag: t.tagName, href: t.getAttribute('href'),
        soon: t.classList.contains('is-soon'),
        name: name.textContent.replace(/\s+/g, ' ').trim(),
        note: note ? note.textContent.trim() : null,
        inAnchor: t.tagName !== 'A' && !!t.closest('a'),
        w: Math.round(r.width), h: Math.round(r.height),
        bg: cs.backgroundColor, cursor: cs.cursor,
        arrow: !!li.querySelector('.ui-card-arrow'),
        ink: getComputedStyle(name).color,
      };
    });
  });

  const live = tiles.filter((t) => !t.soon);
  const soon = tiles.filter((t) => t.soon);

  ok(tiles.length === 6 && live.length === 4 && soon.length === 2,
     `six cards, four live and two announced -> ${tiles.length} / ${live.length} / ${soon.length}`);
  // THE DESTINATIONS ARE UNTOUCHED BY THE REDESIGN, which is the point: the
  // folders did not move, only what the interface calls them. They are
  // root-relative now, because the registry stores them that way.
  ok(live[0].name === 'TODAY' && /social-card\/index\.html$/.test(live[0].href),
     `the Carousel Builder is TODAY and its link is untouched -> "${live[0].name}" `
     + `-> ${live[0].href}`);
  ok(live[1].name === 'TODAY Food' && /food\/index\.html$/.test(live[1].href),
     `Cooking Club is TODAY Food and its link is untouched -> "${live[1].name}" `
     + `-> ${live[1].href}`);
  ok(live[2].name === 'Jenna & Sheinelle'
     && /jenna-sheinelle\/index\.html$/.test(live[2].href),
     `Jenna & Sheinelle is live -> "${live[2].name}" -> ${live[2].href}`);
  ok(live[3].name === 'Franchises' && /franchises\/index\.html$/.test(live[3].href),
     `and Franchises opens its own workspace -> "${live[3].name}" -> ${live[3].href}`);
  ok(soon.map((t) => t.name).join(' | ') === 'Read with Jenna | TODAY Parents',
     `the two still announced, in order -> ${soon.map((t) => t.name).join(' | ')}`);

  // THE REQUIREMENT: there must be no way in.
  ok(soon.every((t) => t.tag !== 'A' && t.href === null && !t.inAnchor),
     'none of them is a link or sits inside one, so there is nothing to click, '
     + 'open in a tab or drag to the address bar');
  ok(soon.every((t) => /coming soon/i.test(t.note || '')),
     `each says so out loud -> "${soon[0].note}"`);
  ok(soon.every((t) => t.cursor === 'default' && !t.arrow),
     `no pointer and no arrow -> ${soon[0].cursor}, arrow ${soon[0].arrow}`);

  // ... and it still has to look like part of the page.
  ok(soon.every((t) => t.w === live[0].w && t.h === live[0].h),
     `the same card at the same size -> ${soon[0].w}x${soon[0].h} against `
     + `${live[0].w}x${live[0].h}`);
  ok(soon.every((t) => t.ink !== live[0].ink),
     `with the name in the dimmed ink -> ${soon[0].ink} against ${live[0].ink}`);
  ok(new Set(soon.map((t) => t.bg)).size === soon.length,
     'each in its own tint, as the live cards are');

  // Tab must walk straight past them.
  const stops = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => {
      const a = document.activeElement;
      if (a === document.body) return 'body';
      return `${a.tagName}${a.classList.contains('is-soon') ? '.is-soon' : ''}`;
    }));
  }
  ok(!stops.some((s) => s.includes('is-soon')),
     `the keyboard never lands on one -> ${[...new Set(stops)].join(', ')}`);

  const was = page.url();
  await page.locator('.ui-card.is-soon').first().click({ force: true });
  await page.waitForTimeout(300);
  ok(page.url() === was, 'and a click on one navigates nowhere at all');

  /* ---- the links still go where they went ---- */

  for (const [i, title] of [[0, 'TODAY | TODAY Artkit'], [1, 'TODAY Food | TODAY Artkit']]) {
    await open('/social-templates/index.html');
    await page.waitForFunction(() => document.body.dataset.shell === 'ready');
    await page.locator('.ui-grid .ui-card[href]').nth(i).click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      // The editing pages carry the ARTKIT HEADER now -- the mark, the way
      // home, and Export -- where they used to carry the same brand band
      // the landing pages have. The rule behind it is the same one: the
      // mark plus the word that follows "TODAY", which here is the
      // product's own.
      const h = document.querySelector('.app-header-inner');
      const mark = h && h.querySelector('.app-logo');
      const icons = h ? [...h.querySelectorAll('img')].filter((i) => i !== mark) : [];
      return {
        title: document.title,
        // THE LOCKUP IS ONE PIECE OF ARTWORK, not the mark with a word set
        // beside it, so the heading is the image's alt text and the shape
        // to check is the supplied file's own aspect.
        alt: mark ? mark.alt : null,
        file: mark ? mark.src.split('/').pop().split('?')[0] : null,
        aspect: mark ? +(mark.naturalWidth / mark.naturalHeight).toFixed(3) : 0,
        logo: mark ? Math.round(mark.getBoundingClientRect().height) : 0,
        loaded: !!(mark && mark.complete && mark.naturalWidth > 0),
        word: !!(h && h.querySelector('.app-name')),
        heading: (document.querySelector('h1') || {}).className,
        home: h ? h.querySelector('.app-home').getAttribute('href') : null,
        // THE LOCKUP IS ITSELF A WAY HOME, and the affordance must cost the
        // bar nothing: its depth is what the card's height budget is
        // measured against.
        brandHref: mark && mark.closest('a') ? mark.closest('a').getAttribute('href') : null,
        bar: h ? +h.getBoundingClientRect().height.toFixed(2) : 0,
        exportBtn: !!document.getElementById('exportBtn'),
        // the two supplied icons, and no drawn glyph left behind
        iconFiles: icons.map((i) => i.src.split('/').pop().split('?')[0]).sort(),
        iconsLoaded: icons.every((i) => i.complete && i.naturalWidth > 0),
        // TWO drawn glyphs are expected now: the search field's magnifier
        // and the back control's chevron. The point of this count was that
        // no HAND-DRAWN substitute for the two supplied PNG icons was left
        // behind, and that still holds -- both belong to controls that did
        // not exist when the count was written, and each is drawn the way
        // an interface glyph in this bar is drawn.
        drawnGlyphs: h ? h.querySelectorAll('svg').length : -1,
        // the workspace itself must still be there
        canvas: !!document.getElementById('canvas'),
      };
    });
    ok(r.title === title && r.canvas,
       `tile ${i + 1} opens the same workspace, titled "${r.title}"`);
    // THE LOCKUP CARRIES THE HEADING. The bar's centre slot is gone -- no
    // title on a template, no way back on a landing page -- so the mark's own
    // alt text is each page's h1, which is the pattern the old brand band
    // used where a page's name WAS the mark.
    ok(r.file === 'artkit-logo.png' && r.alt === 'TODAY Artkit' && r.loaded && !r.word
       && r.heading === 'app-brand',
       `the supplied lockup is the brand AND the heading -> `
       + `${r.file}, alt "${r.alt}"`);
    // The supplied artwork is 2183x301, i.e. 7.252:1. The built file is
    // sized by its HEIGHT so the integer rounding costs 0.001 rather than
    // the 0.021 a round width would have.
    ok(Math.abs(r.aspect - 7.252) < 0.005 && r.logo > 0,
       `at the artwork's own proportions -> ${r.aspect}:1, drawn ${r.logo}px tall`);
    ok(r.iconFiles.join() === 'icon-download.png,icon-home.png' && r.iconsLoaded
       && r.drawnGlyphs === 2,
       `and the two supplied icons, with the search's glass and the back `
       + `chevron drawn -> ${r.iconFiles.join(', ')}, ${r.drawnGlyphs} svg`);
    ok(r.exportBtn && /index\.html$/.test(r.home || ''),
       `an Export button and a way home -> ${r.home}`);
    ok(/index\.html$/.test(r.brandHref || '') && r.brandHref === r.home,
       `and the lockup is a second one, to the same place -> ${r.brandHref}`);
    // 58px with a 26px lockup, before the link existed. An affordance that
    // padded or boxed the anchor would show up here as a deeper bar and a
    // smaller card.
    ok(r.bar === 58 && r.logo === 26,
       `the bar is the depth it was, carrying the lockup at its own height `
       + `-> ${r.bar} / ${r.logo}`);
    // And it really navigates: a title attribute is not a link.
    await page.click('.app-brand-link');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    // The home page is the APPLICATION SHELL now, so what says we arrived is
    // its own unlinked lockup and the library's heading -- the home page is
    // the one page whose mark is not a link, being already there.
    await page.waitForFunction(() => document.body.dataset.shell === 'ready');
    ok(/\/index\.html$/.test(page.url()) && !!(await page.$('.ui-brand img'))
       && !(await page.$('.ui-brand a'))
       && (await page.$eval('.ui-title', (n) => n.textContent)) === 'Template library',
       `clicking the lockup lands on the Artkit home -> ${page.url().split('/').pop()}`);
  }

  /* ---- ONE BAR ON EVERY PAGE ---- */

  // The shell is the same everywhere and now holds the SAME THINGS
  // everywhere: the lockup and the way home at the left, Export hard right
  // where there is something to export, and nothing between them. The
  // centre slot, the lavender band under it and the line of explanatory
  // copy all went by request, so what this pass mostly checks is that none
  // of them survived anywhere. The depth is checked on every page because
  // it is what the card's height budget is measured against -- a bar a few
  // pixels deeper on one page would be a smaller card on it.
  // THE LIBRARY PAGES LEFT THIS LIST. They carry the application shell now
  // -- a deeper header over a persistent sidebar -- which tests/artkit-ui.js
  // checks on its own terms. What remains here is every page that holds a
  // CANVAS, which is where `.app-header` still lives and where its depth is
  // what the card's height budget is measured against.
  const SHELL = [
    ['/editorial-templates/calendar/index.html', 'tool'],
    ['/editorial-templates/trivia-tease/index.html', 'tool'],
    ['/editorial-templates/word-explain/index.html', 'tool'],
    ['/editorial-templates/tease-image-branding-kit/index.html', 'tool'],
    ['/split-image/index.html', 'tool'],
    ['/social-templates/social-card/index.html', 'tool'],
    ['/social-templates/food/index.html', 'tool'],
  ];
  for (const [u, kind] of SHELL) {
    await open(u);
    const b = await page.evaluate(() => {
      const bar = document.querySelector('.app-header-inner');
      const q = (sel) => !!document.querySelector(sel);
      const h1s = [...document.querySelectorAll('h1')];
      // The bar is its own block, so the page's content must start clear of
      // it -- the tuck that used to belong to the band would now pull the
      // first thing up through the bar.
      const after = document.querySelector('.app-header').nextElementSibling;
      const barBox = document.querySelector('.app-header').getBoundingClientRect();
      // The first child that actually RENDERS: the calendar's .tool-main
      // opens with an empty #proofNote, whose box is 0x0 at the origin.
      const firstBox = after
        ? [...after.children].find((el) => el.getBoundingClientRect().height > 0) : null;
      return {
        bars: document.querySelectorAll('.app-header-inner').length,
        h: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
        logo: Math.round((document.querySelector('.app-logo') || { getBoundingClientRect: () => ({ height: 0 }) })
          .getBoundingClientRect().height),
        linked: q('.app-brand-link'),
        home: q('.app-home'),
        exportBtn: q('#exportBtn'),
        dialog: q('#exportModal'),
        // ONE heading, and it is the lockup, on every page.
        headings: h1s.map((h) => h.className),
        // Everything that change removed, on every page: the centre slot and
        // its occupant, the band, the intro, and the shell the bar replaced
        // before them.
        // `.app-back` IS NO LONGER IN THIS LIST, and that is deliberate
        // rather than an omission: what went was a `‹ back` TEXT LINK in
        // the bar's CENTRE slot, on the two landing pages. The back ICON in
        // the LEFT group, on the workspaces, was asked for by name
        // afterwards. `.app-centre` and `.app-title` stay here, so the
        // centre slot itself is still gone -- which is what that assertion
        // was about.
        gone: ['.app-centre', '.app-title', '.brand-band',
               '.page-intro', '.home-link', '.export-panel'].filter(q),
        // and the back control is in the LEFT group, before the home icon
        back: (() => {
          const b = document.querySelector('.app-back');
          const home = document.querySelector('.app-home');
          if (!b || !home) return null;
          const bb = b.getBoundingClientRect();
          const hb = home.getBoundingClientRect();
          return {
            tag: b.tagName,
            first: bb.left < hb.left,
            box: [Math.round(bb.width), Math.round(bb.height)],
            sameBox: Math.round(bb.width) === Math.round(hb.width)
              && Math.round(bb.height) === Math.round(hb.height),
            glyph: b.querySelectorAll('svg').length,
            img: b.querySelectorAll('img').length,
            title: b.title,
            label: b.getAttribute('aria-label'),
          };
        })(),
        after: after ? after.className.split(' ')[0] : null,
        padTop: after ? getComputedStyle(after).paddingTop : null,
        clear: firstBox
          ? +(firstBox.getBoundingClientRect().top - barBox.bottom).toFixed(1) : null,
      };
    });
    ok(b.bars === 1 && b.h === 58 && b.logo === 26,
       `${u}: one bar, 58px deep, lockup at 26 -> ${b.h} / ${b.logo}`);
    ok(b.home === (kind !== 'home') && b.linked === (kind !== 'home'),
       `${u}: a way home, except on the home page itself -> icon ${b.home}`);
    ok(b.gone.length === 0,
       `${u}: no centre slot, no band, no intro -> ${b.gone.join(' ') || 'none left'}`);
    // THE BACK ICON SHARES THE HOME ICON'S BOX and sits before it. It is a
    // BUTTON rather than an anchor, because its destination is not known
    // until it is pressed, and its glyph is DRAWN -- the supplied PNG set
    // is three files and stays three.
    ok(!!b.back && b.back.tag === 'BUTTON' && b.back.first && b.back.sameBox
       && b.back.box[0] === 34 && b.back.glyph === 1 && b.back.img === 0
       && b.back.title === b.back.label,
       `${u}: back before home, in the home icon's own box -> `
       + `<${b.back && b.back.tag}> ${b.back && b.back.box.join('x')}, `
       + `"${b.back && b.back.title}"`);
    ok(b.headings.length === 1 && b.headings[0] === 'app-brand',
       `${u}: the lockup is the one heading -> ${b.headings.join(', ') || 'NONE'}`);
    // The intro's <header> used to be the bar's neighbour on a tool page;
    // with it gone the padding had to move to `.tool-main`, which carried
    // none -- so this reads the padding itself rather than where the first
    // child happens to land, which its own margin also moves. The two card
    // workspaces keep `.builder`'s own tighter padding, because their height
    // budget is measured against it.
    ok(b.clear > 0 && (b.after === 'builder' || b.padTop === '28px'),
       `${u}: its content starts clear of the bar -> ${b.padTop} of padding on `
       + `<${b.after}>, first child ${b.clear}px down`);
    ok(b.exportBtn === (kind === 'tool') && b.dialog === (kind === 'tool'),
       `${u}: Export ${kind === 'tool' ? 'in the bar' : 'nowhere, with nothing to export'}`);
  }

  /* ---- the back control: where it goes, and that it never leaves ---- */

  // THERE ARE TWO ANSWERS AND THE TITLE HAS TO MATCH THE ONE THAT WILL RUN.
  // Arrive from inside Artkit and back is the last page you were on; arrive
  // from a bookmark, a pasted link or anywhere else and it is the SECTION
  // SHELF THIS TEMPLATE SITS ON, resolved from the registry.
  //
  // The shelf is derived rather than written into each page because a
  // relative href would get two of the nine wrong, and those two are
  // checked here by name: `split-image/` sits at the repository root and
  // belongs to TODAY.com, and `editorial-templates/calendar/` belongs to
  // START TODAY rather than to the section its folder is named after.
  const BACK = [
    ['/editorial-templates/calendar/index.html', 'Start TODAY'],
    ['/editorial-templates/trivia-tease/index.html', 'TODAY.com'],
    ['/editorial-templates/word-explain/index.html', 'TODAY.com'],
    ['/editorial-templates/tease-image-branding-kit/index.html', 'TODAY.com'],
    ['/split-image/index.html', 'TODAY.com'],
    ['/social-templates/social-card/index.html', 'Social'],
    ['/social-templates/food/index.html', 'Social'],
    ['/social-templates/franchises/index.html', 'Social'],
    ['/social-templates/jenna-sheinelle/index.html', 'Social'],
  ];
  for (const [u, shelf] of BACK) {
    // `goto` sends no referrer, which IS the cold-open case: a bookmark, a
    // pasted link, a new tab.
    await open(u);
    await page.waitForTimeout(500);
    const said = await page.$eval('.app-back', (n) => n.title);
    await page.click('.app-back');
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => document.body.dataset.shell === 'ready');
    const landed = await page.$eval('.ui-title', (n) => n.textContent);
    ok(said === 'Back to ' + shelf && landed === shelf,
       `${u}: opened cold, back goes to its own shelf -> "${said}", landed on ${landed}`);
  }

  // AND WITH HISTORY IT IS THE PAGE YOU CAME FROM, which is what the
  // control was asked for. A real click-through, not a synthesised one.
  await open('/index.html');
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  await page.click('.ui-nav a[href$="social-templates/index.html"]');
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  await page.click('.ui-grid .ui-card[href$="food/index.html"]');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(700);
  const warm = await page.evaluate(() => ({
    ref: document.referrer,
    title: document.querySelector('.app-back').title,
  }));
  await page.click('.app-back');
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  const warmLanded = await page.$eval('.ui-title', (n) => n.textContent);
  ok(warm.title === 'Back' && /social-templates\/index\.html$/.test(warm.ref)
     && warmLanded === 'Social',
     `reached from the Social shelf, back says "${warm.title}" and returns there `
     + `-> ${warmLanded}`);

  // IT NEVER LEAVES ARTKIT, and this is the check that needs a real second
  // ORIGIN rather than a second path: 127.0.0.1 and localhost serve the
  // same files from different origins, so a link from one to the other is a
  // genuine cross-origin referrer. GitHub Pages serves this repository
  // under a PROJECT SUBPATH, which is why the test is against the site ROOT
  // and not merely the origin -- a referrer of the user site's own root is
  // outside Artkit and must not be returned to.
  const OTHER = BASE.includes('localhost')
    ? BASE.replace('localhost', '127.0.0.1')
    : BASE.replace('127.0.0.1', 'localhost');
  await page.goto(OTHER + '/social-templates/index.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.body.dataset.shell === 'ready');
  await page.evaluate((u) => {
    const a = document.createElement('a');
    a.id = 'xorigin'; a.href = u; a.textContent = 'x';
    document.body.appendChild(a);
  }, BASE + '/social-templates/food/index.html');
  await page.click('#xorigin');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(700);
  const xo = await page.evaluate(() => ({
    ref: document.referrer,
    title: document.querySelector('.app-back').title,
  }));
  await page.click('.app-back');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400);
  ok(xo.ref.startsWith(OTHER) && xo.title === 'Back to Social'
     && page.url().startsWith(BASE),
     `arrived across origins from ${xo.ref}, back stays on this one `
     + `-> ${page.url().replace(BASE, '')}`);

  /* ---- and every tool still exports, through the bar ---- */

  // The dialog's field and button kept the ids they had in the panel, which
  // is what let every engine's own download handler carry on untouched. This
  // is what says that worked: a real click, a real file.
  for (const u of ['/editorial-templates/calendar/index.html',
                   '/editorial-templates/trivia-tease/index.html',
                   '/editorial-templates/word-explain/index.html',
                   '/editorial-templates/tease-image-branding-kit/index.html',
                   '/split-image/index.html']) {
    await open(u);
    await page.waitForTimeout(600);
    await page.click('#exportBtn');
    await page.waitForTimeout(250);
    const opened = await page.evaluate(() => ({
      open: document.getElementById('exportModal').open,
      value: document.getElementById('filename').value,
      caret: document.getElementById('filename').selectionStart,
    }));
    await page.keyboard.type('probe-TE');
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
      page.click('#downloadBtn'),
    ]);
    await page.waitForTimeout(250);
    const shut = await page.evaluate(() => !document.getElementById('exportModal').open);
    ok(opened.open && /^-\d{6}$/.test(opened.value) && opened.caret === 0,
       `${u}: Export opens with today's date and the caret in front -> "${opened.value}"`);
    ok(dl && dl.suggestedFilename() === `probe-TE${opened.value}.jpg` && shut,
       `${u}: and it still writes the file -> ${dl ? dl.suggestedFilename() : 'none'}`);
  }

  // The calendar lost its Download TAB with the panel inside it; the other
  // three must still work, and nothing names a tab in its JS.
  await open('/editorial-templates/calendar/index.html');
  const tabs = await page.evaluate(async () => {
    const names = [...document.querySelectorAll('.tab')].map((t) => t.dataset.tab);
    const last = document.querySelector('.tab[data-tab="colors"]');
    last.click();
    await new Promise((r) => setTimeout(r, 150));
    const shown = [...document.querySelectorAll('.tab-panel')]
      .filter((p) => !p.hidden).map((p) => p.dataset.panel);
    return { names, shown };
  });
  ok(tabs.names.join() === 'content,theme,colors' && tabs.shown.join() === 'colors',
     `the calendar keeps its three tabs and they still switch -> ${tabs.names.join(', ')}`);

  /* ---- and the Recipe stub still points at it ---- */

  await open('/social-templates/food/recipe.html');
  await page.waitForTimeout(600);
  ok(/\/food\/index\.html$/.test(page.url()) || /\/food\/$/.test(page.url()),
     `the Recipe redirect still lands in the workspace -> ${page.url().split('/').slice(-2).join('/')}`);

  /* ---- every other page still renders ---- */

  for (const u of ['/index.html', '/editorial-templates/index.html', '/split-image/index.html',
                   '/editorial-templates/calendar/index.html']) {
    await open(u);
    // EVERY LOCAL STYLESHEET CARRIES ITS CACHE-BUSTING QUERY. This used to
    // name toolbox.css, which was the only one; a library page loads the
    // shell's instead, so the check reads whatever local sheet the page
    // actually links rather than a file name that is no longer universal.
    const r = await page.evaluate(() => {
      const local = [...document.querySelectorAll('link[rel="stylesheet"]')]
        .filter((l) => !/^https?:/.test(l.getAttribute('href')));
      return {
        sheets: local.map((l) => l.getAttribute('href').split('/').pop()),
        unversioned: local
          .filter((l) => !/\?v=/.test(l.getAttribute('href')))
          .map((l) => l.getAttribute('href')),
        links: [...document.querySelectorAll('a[href]')].length,
      };
    });
    ok(r.sheets.length > 0 && r.unversioned.length === 0 && r.links > 0,
       `${u} still styled, every local sheet versioned -> `
       + `${r.sheets.join(', ')}, ${r.links} links on it`);
  }

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
