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
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });

  const open = async (u) => {
    await page.goto(BASE + u, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
  };

  /* ---- the Social Templates page ---- */

  await open('/social-templates/index.html');
  const tiles = await page.evaluate((src) => {
    const label = eval(src);
    return [...document.querySelectorAll('.card-grid > li')].map((li) => {
      const t = li.querySelector('.template-tile');
      const cs = getComputedStyle(t);
      const r = t.getBoundingClientRect();
      const note = li.querySelector('.tile-soon');
      return {
        tag: t.tagName, href: t.getAttribute('href'),
        soon: t.classList.contains('is-soon'),
        name: label(li.querySelector('.tile-label')),
        note: note ? note.textContent.trim() : null,
        inAnchor: t.tagName !== 'A' && !!t.closest('a'),
        w: Math.round(r.width), h: Math.round(r.height),
        bg: cs.backgroundColor, cursor: cs.cursor, select: cs.userSelect,
        ink: getComputedStyle(li.querySelector('.tile-label')).color,
      };
    });
  }, LABEL);

  const live = tiles.filter((t) => !t.soon);
  const soon = tiles.filter((t) => t.soon);

  ok(tiles.length === 5 && live.length === 2 && soon.length === 3,
     `five tiles, two live and three announced -> ${tiles.length} / ${live.length} / ${soon.length}`);
  ok(live[0].name === 'TODAY' && live[0].href === 'social-card/index.html',
     `the Carousel Builder is TODAY now and its link is untouched -> "${live[0].name}" `
     + `-> ${live[0].href}`);
  ok(live[1].name === 'TODAY Food' && live[1].href === 'food/index.html',
     `Cooking Club is TODAY Food and its link is untouched -> "${live[1].name}" `
     + `-> ${live[1].href}`);
  ok(soon.map((t) => t.name).join(' | ')
     === 'Jenna & Sheinelle | Read with Jenna | TODAY Parents',
     `the three announced ones, in order -> ${soon.map((t) => t.name).join(' | ')}`);

  // THE REQUIREMENT: there must be no way in.
  ok(soon.every((t) => t.tag !== 'A' && t.href === null && !t.inAnchor),
     'none of them is a link or sits inside one, so there is nothing to click, '
     + 'open in a tab or drag to the address bar');
  ok(soon.every((t) => /coming soon/i.test(t.note || '')),
     `each says so out loud -> "${soon[0].note}"`);
  ok(soon.every((t) => t.cursor === 'default' && t.select === 'none'),
     `no pointer and no text selection -> ${soon[0].cursor} / ${soon[0].select}`);

  // ... and it still has to look like part of the page.
  ok(soon.every((t) => t.w === live[0].w && t.h === live[0].h),
     `the same tile at the same size -> ${soon[0].w}x${soon[0].h} against `
     + `${live[0].w}x${live[0].h}`);
  ok(soon.every((t) => t.bg !== live[0].bg && t.bg !== live[1].bg && t.ink !== live[0].ink),
     `pale rather than saturated, with the name in the body ink -> ${soon[0].bg} / ${soon[0].ink}`);
  ok(new Set(soon.map((t) => t.bg)).size === 3,
     'each in its own colour, as the live tiles are');

  // Tab must walk straight past them.
  const stops = [];
  for (let i = 0; i < 8; i++) {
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
  await page.locator('.is-soon').first().click({ force: true });
  await page.waitForTimeout(300);
  ok(page.url() === was, 'and a click on one navigates nowhere at all');

  /* ---- the links still go where they went ---- */

  for (const [i, title] of [[0, 'TODAY | TODAY Artkit'], [1, 'TODAY Food | TODAY Artkit']]) {
    await open('/social-templates/index.html');
    await page.locator('.card-grid .template-tile[href]').nth(i).click();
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
        drawnGlyphs: h ? h.querySelectorAll('svg').length : -1,
        // the workspace itself must still be there
        canvas: !!document.getElementById('canvas'),
      };
    });
    ok(r.title === title && r.canvas,
       `tile ${i + 1} opens the same workspace, titled "${r.title}"`);
    ok(r.file === 'artkit-logo.png' && r.alt === 'TODAY Artkit' && r.loaded && !r.word
       && r.heading === 'app-brand',
       `the supplied lockup carries the page heading -> ${r.file}, alt "${r.alt}"`);
    // The supplied artwork is 2183x301, i.e. 7.252:1. The built file is
    // sized by its HEIGHT so the integer rounding costs 0.001 rather than
    // the 0.021 a round width would have.
    ok(Math.abs(r.aspect - 7.252) < 0.005 && r.logo > 0,
       `at the artwork's own proportions -> ${r.aspect}:1, drawn ${r.logo}px tall`);
    ok(r.iconFiles.join() === 'icon-download.png,icon-home.png' && r.iconsLoaded
       && r.drawnGlyphs === 0,
       `and the two supplied icons, with no drawn glyph left -> ${r.iconFiles.join(', ')}`);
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
    ok(/\/index\.html$/.test(page.url()) && !!(await page.$('.brand-band .site-logo')),
       `clicking the lockup lands on the Artkit home -> ${page.url().split('/').pop()}`);
  }

  /* ---- and the Recipe stub still points at it ---- */

  await open('/social-templates/food/recipe.html');
  await page.waitForTimeout(600);
  ok(/\/food\/index\.html$/.test(page.url()) || /\/food\/$/.test(page.url()),
     `the Recipe redirect still lands in the workspace -> ${page.url().split('/').slice(-2).join('/')}`);

  /* ---- every other page still renders ---- */

  for (const u of ['/index.html', '/editorial-templates/index.html', '/split-image/index.html',
                   '/editorial-templates/calendar/index.html']) {
    await open(u);
    const r = await page.evaluate(() => ({
      v: [...document.querySelectorAll('link[href*="toolbox.css"]')]
        .map((l) => (l.getAttribute('href').split('?')[1] || '')).join(),
      styled: getComputedStyle(document.body).backgroundColor,
      links: [...document.querySelectorAll('a[href]')].length,
    }));
    ok(r.v.startsWith('v=') && r.links > 0,
       `${u} still styled at ${r.v}, ${r.links} links on it`);
  }

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
