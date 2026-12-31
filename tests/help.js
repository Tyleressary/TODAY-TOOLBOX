// The Help page.
//
// IT IS A PAGE OF COPY, so most of what matters here is NOT the prose -- that
// is editorial and will be rewritten -- but the STRUCTURE the prose sits in,
// and the handful of facts on it that a later change to the application could
// silently falsify.
//
// Two of those are pinned by name, because they are the claims most likely to
// drift into being wrong:
//   * DUPLICATE AND REORDER EXIST IN TODAY FOOD ONLY. `assets/carousel.js`
//     defaults both to false and `social-templates/food/carousel.js` is the
//     one caller turning them on. Turn them on elsewhere and this suite says
//     the Help page now understates what Artkit can do.
//   * EVERY TEMPLATE OFFERS ITS OWN APPROVED GROUNDS -- six supplied files on
//     TODAY, four solid colours on Jenna & Sheinelle, none at all on the
//     Commercial Break templates. The page said "TODAY only" until the second
//     of those existed.
//   * ONLY THE FOUR CAROUSEL WORKSPACES SAVE ANYTHING. `assets/store.js` is
//     loaded by exactly four pages. Add a fifth and the page is out of date.
// All three are checked against the SOURCE rather than against the sentence, so
// the test fails when the application moves, which is the point.
//
// The rest is the brief's own list: five categories carrying its questions,
// an accordion that works from the keyboard, the contact link, reading
// measures that do not stretch, and no sideways scroll at any width.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

// The brief's own five categories and their questions, verbatim. A question
// dropped or reworded without the brief changing is a regression.
const FAQ = {
  'Using Artkit': [
    'What is Artkit?',
    'How do I find the right template?',
    'How do I create a graphic?',
    'Where are the controls for a card?',
    'How do I create a carousel?',
    'How do I add, duplicate, reorder, or delete cards?',
    'What does Coming Soon mean?',
  ],
  'Design & typography': [
    'Why does my text automatically change size?',
    'Why does my text automatically wrap?',
    'Can I manually change line breaks?',
    'How does automatic text contrast work?',
    'Why are some design elements restricted?',
    'What are social media safe areas?',
    'What should I do if my text is too long?',
  ],
  'Images & backgrounds': [
    'How do I upload and reposition a photograph?',
    'What is the difference between a Background Image and an Inset Image?',
    'How do I change the background color?',
    'Why does the gradient turn off when I select a color background?',
  ],
  'Saving & exporting': [
    'Where is my work saved?',
    'Can I access my work from another computer?',
    'Can other team members see my work in progress?',
    'What happens if I close my browser?',
    'How do I export my graphics?',
    'What file-naming convention should I follow?',
  ],
  'Support & feedback': [
    'What should I do if a template is not working correctly?',
    'Can I request a new template?',
    'How can I suggest an improvement?',
  ],
};

const EMAIL = 'tyler.essary@nbcuni.com';
const SUBJECT = 'Artkit \u2014 Question or Feedback';

// Relative luminance and contrast, the same arithmetic the card engines use,
// so "readable text contrast" is measured rather than asserted.
const relLum = (r, g, b) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [x, y] = [relLum(...a), relLum(...b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const rgb = (s) => s.match(/\d+/g).slice(0, 3).map(Number);

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1672, height: 941 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL/.test(m.text())) errs.push('C: ' + m.text());
  });

  // Anything the page asks for and does not get. An illustration that is not
  // there renders as nothing at all and looks exactly like a design choice,
  // which is the fault tests/artkit-ui.js records for the card drawings.
  const bad = [];
  page.on('response', (r) => {
    if (r.status() !== 200 && r.status() !== 304) bad.push(`${r.status()} ${r.url()}`);
  });

  const open = async (w = 1672) => {
    await page.setViewportSize({ width: w, height: 941 });
    await page.goto(BASE + '/help/index.html', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
  };

  await open();

  /* ---------------- THE SHELL IS STILL THE SHELL ---------------- */

  // The brief asks that the header, sidebar, breadcrumbs and global search be
  // MAINTAINED, so the redesign must not have forked any of them.
  const shell = await page.evaluate(() => ({
    header: !!document.querySelector('.ui-header'),
    side: !!document.querySelector('.ui-side'),
    search: !!document.querySelector('#templateSearch'),
    h1: document.querySelector('h1') && document.querySelector('h1').className,
    active: [...document.querySelectorAll('.ui-nav-item.is-active')].map((n) => n.textContent.trim()),
    crumbs: document.querySelector('.ui-crumbs')
      && document.querySelector('.ui-crumbs').textContent.replace(/\s+/g, ' ').trim(),
    back: !!document.querySelector('.app-back') || !!document.getElementById('appBack'),
  }));
  ok(shell.header && shell.side && shell.search,
     'the shell is still header, sidebar and global search');
  ok(shell.h1 === 'ui-brand', `the lockup is still the page's heading -> ${shell.h1}`);
  ok(shell.active.length === 1 && shell.active[0] === 'Help',
     `Help is the one marked section -> ${shell.active.join(', ') || '(none)'}`);
  ok(shell.crumbs === 'Template library / Help',
     `the breadcrumb leads up -> ${shell.crumbs}`);
  ok(!shell.back, 'no back control: a library page has a sidebar and crumbs already');

  // THE SHELL'S OWN PAGE TITLE IS STILL IN THE DOCUMENT, and only hidden
  // visually. `shell.js` writes it on every library page and
  // `tests/artkit-ui.js` reads it; removing it would mean forking the shell
  // for one page, and a screen reader would lose the heading.
  const title = await page.evaluate(() => {
    const t = document.querySelector('.ui-title');
    if (!t) return null;
    const b = t.getBoundingClientRect();
    return { text: t.textContent.trim(), w: b.width, h: b.height };
  });
  ok(title && title.text === 'Help' && title.w <= 1 && title.h <= 1,
     `the shell's "Help" heading is kept for the outline and hidden visually -> `
     + (title ? `"${title.text}" at ${Math.round(title.w)}x${Math.round(title.h)}` : 'MISSING'));

  /* ---------------- THE SECTIONS THE BRIEF ASKS FOR ---------------- */

  const parts = await page.evaluate(() => {
    const txt = (s) => { const n = document.querySelector(s); return n ? n.textContent.replace(/\s+/g, ' ').trim() : null; };
    return {
      welcome: txt('.help-welcome h2'),
      welcomeCopy: txt('.help-welcome p'),
      cards: [...document.querySelectorAll('.help-card h3')].map((n) => n.textContent.trim()),
      smart: [...document.querySelectorAll('.help-h')].map((n) => n.textContent.trim()),
      contact: txt('.help-contact h2'),
    };
  });
  ok(parts.welcome === 'How can we help?', `the welcome headline -> ${parts.welcome}`);
  ok(/Everything you need to get started creating on-brand graphics with Artkit/.test(parts.welcomeCopy || ''),
     'the welcome copy is the brief\u2019s');
  ok(parts.cards.length === 3
     && parts.cards[0] === 'Find a template'
     && parts.cards[1] === 'Create your graphic'
     && /^Export . save$/.test(parts.cards[2]),
     `three Getting started cards -> ${parts.cards.join(' | ')}`);
  ok(parts.smart.includes('Getting started')
     && parts.smart.includes('Designed to make design easier')
     && parts.smart.includes('Frequently asked questions'),
     `the page's sections -> ${parts.smart.join(' | ')}`);
  ok(parts.contact === 'Still need help?', `the contact headline -> ${parts.contact}`);

  /* ---------------- THE FAQ ---------------- */

  const faq = await page.evaluate(() => [...document.querySelectorAll('.help-faq-cat')].map((c) => ({
    name: c.querySelector('h3').textContent.replace(/\s+/g, ' ').trim(),
    qs: [...c.querySelectorAll('.help-q > summary')].map((s) =>
      // The chevron is an inline SVG inside the summary and contributes no
      // text; what is left is the question.
      s.textContent.replace(/\s+/g, ' ').trim()),
    answered: [...c.querySelectorAll('.help-q .help-a')].length,
  })));

  const want = Object.entries(FAQ);
  ok(faq.length === want.length,
     `${want.length} FAQ categories -> ${faq.length}: ${faq.map((f) => f.name).join(' | ')}`);

  const missing = [];
  want.forEach(([name, qs], i) => {
    const got = faq[i];
    if (!got) { missing.push(`${name}: the whole category`); return; }
    if (got.name !== name) missing.push(`category ${i}: "${got.name}" where the brief says "${name}"`);
    qs.forEach((q) => { if (!got.qs.includes(q)) missing.push(`${name}: "${q}"`); });
    got.qs.forEach((q) => { if (!qs.includes(q)) missing.push(`${name}: unexpected "${q}"`); });
  });
  const total = want.reduce((n, [, qs]) => n + qs.length, 0);
  ok(!missing.length,
     `all ${total} of the brief's questions are on the page, in its own categories`
     + `${missing.length ? ' -> ' + missing.join('; ') : ''}`);
  ok(faq.every((c) => c.answered === c.qs.length),
     'every question carries an answer');

  /* ---------------- THE ACCORDION ---------------- */

  // It is a native <details>/<summary>, so the keyboard behaviour and the
  // expanded state a screen reader reads are the BROWSER'S rather than
  // listeners to keep in step -- the same reasoning the export <dialog>
  // follows. The test is therefore that the native element is what is there,
  // and that it really does respond to the keyboard.
  const native = await page.evaluate(() =>
    [...document.querySelectorAll('.help-q')].every((n) => n.tagName === 'DETAILS'
      && n.firstElementChild && n.firstElementChild.tagName === 'SUMMARY'));
  ok(native, 'each question is a native <details> with a <summary>');

  const closed = await page.$$eval('.help-q[open]', (n) => n.length);
  ok(closed === 0, `every answer starts closed -> ${closed} open`);

  // Click.
  await page.click('.help-q:nth-of-type(1) > summary');
  let state = await page.evaluate(() => document.querySelector('.help-q').open);
  ok(state === true, 'a click opens an answer');
  await page.click('.help-q:nth-of-type(1) > summary');
  state = await page.evaluate(() => document.querySelector('.help-q').open);
  ok(state === false, 'a second click closes it');

  // Keyboard. The summary must be reachable by Tab and operable by Enter --
  // which is the whole reason this is a <summary> and not a styled <div>.
  const kb = await page.evaluate(() => {
    const s = document.querySelector('.help-q > summary');
    s.focus();
    return document.activeElement === s;
  });
  ok(kb, 'a summary takes focus');
  await page.keyboard.press('Enter');
  state = await page.evaluate(() => document.querySelector('.help-q').open);
  ok(state === true, 'Enter opens it from the keyboard');
  await page.keyboard.press('Enter');
  state = await page.evaluate(() => document.querySelector('.help-q').open);
  ok(state === false, 'Enter closes it again');

  // THE FOCUS RING IS THE SHELL'S ONE RING and takes no layout space, so a
  // control cannot shift when it is reached from the keyboard.
  const ring = await page.evaluate(() => {
    const s = document.querySelector('.help-q > summary');
    s.focus();
    const cs = getComputedStyle(s);
    return { w: cs.outlineWidth, style: cs.outlineStyle };
  });
  ok(parseFloat(ring.w) >= 2 && ring.style !== 'none',
     `a focused question draws the shell's ring -> ${ring.style} ${ring.w}`);

  // The native marker is off and the drawn chevron is what says which way it
  // goes -- one transform rather than two icons.
  // IT IS READ AFTER THE TRANSITION SETTLES, which is not a nicety: the
  // transform is animated, so a read taken straight after `open` changes
  // returns whatever the ramp is passing through. Measured both ways -- read
  // immediately, the closed and the open states both came back as the SAME
  // in-flight matrix and the check failed on a chevron that turns perfectly.
  const chevAt = async (open) => {
    await page.evaluate((o) => { document.querySelector('.help-q').open = o; }, open);
    await page.waitForTimeout(260);
    return page.evaluate(() =>
      getComputedStyle(document.querySelector('.help-q .help-chev')).transform);
  };
  const shut = await chevAt(false);
  const opened = await chevAt(true);
  await page.evaluate(() => { document.querySelector('.help-q').open = false; });
  const marker = await page.$eval('.help-q > summary', (s) => getComputedStyle(s).listStyleType);
  ok(marker === 'none' && shut !== opened,
     `the chevron turns and the native marker is off -> ${marker}, ${shut} / ${opened}`);

  /* ---------------- THE CONTACT BLOCK ---------------- */

  const contact = await page.evaluate(() => {
    const a = document.querySelector('.help-btn');
    const cs = getComputedStyle(a);
    return {
      href: a.getAttribute('href'),
      label: a.textContent.replace(/\s+/g, ' ').trim(),
      ink: cs.color,
      bg: cs.backgroundColor,
      email: document.querySelector('.help-email')
        && document.querySelector('.help-email').textContent.trim(),
      name: document.querySelector('.help-who-name')
        && document.querySelector('.help-who-name').textContent.trim(),
      selectable: document.querySelector('.help-email')
        && getComputedStyle(document.querySelector('.help-email')).userSelect,
    };
  });
  const url = new URL(contact.href);
  ok(url.protocol === 'mailto:' && url.pathname === EMAIL,
     `the button opens a mail client addressed to Tyler -> ${contact.href}`);
  ok(url.searchParams.get('subject') === SUBJECT,
     `with the brief's subject line -> ${JSON.stringify(url.searchParams.get('subject'))}`);
  ok(contact.label === 'Contact Tyler', `labelled Contact Tyler -> ${contact.label}`);
  ok(contact.email === EMAIL, `the address is on the page as text -> ${contact.email}`);
  ok(contact.name === 'Tyler Essary', `and the name beside it -> ${contact.name}`);
  // It must be SELECTABLE, which the brief asks for in those words.
  ok(contact.selectable !== 'none', `the address can be selected -> ${contact.selectable}`);
  // THE BUTTON'S LABEL MUST BE VISIBLE ON ITS OWN FILL. It shipped for one
  // build as ink on ink -- `.help a` is (0,1,1) and a bare `.help-btn` was
  // (0,1,0), so the anchor rule won and the pill drew a black blob with no
  // type in it. Measured, not eyeballed.
  ok(contrast(rgb(contact.ink), rgb(contact.bg)) >= 4.5,
     `the button's label reads on its own fill -> `
     + contrast(rgb(contact.ink), rgb(contact.bg)).toFixed(2) + ':1');

  /* ---------------- CONTRAST ON THE TINTED BANDS ---------------- */

  const inks = await page.evaluate(() => {
    const read = (sel, pick) => {
      const n = document.querySelector(sel);
      return { fg: getComputedStyle(pick ? n.querySelector(pick) : n).color,
               bg: getComputedStyle(n).backgroundColor };
    };
    return {
      welcome: read('.help-welcome', 'p'),
      contact: read('.help-contact', '.help-who-role'),
      card: read('.help-card', 'p'),
    };
  });
  const ratios = Object.entries(inks).map(([k, v]) =>
    [k, contrast(rgb(v.fg), rgb(v.bg))]);
  ok(ratios.every(([, r]) => r >= 4.5),
     'the ink on every tinted band clears 4.5:1 -> '
     + ratios.map(([k, r]) => `${k} ${r.toFixed(2)}`).join(', '));

  /* ---------------- MEASURES AND SPACING ---------------- */

  // THE BANDS FILL THE COLUMN and the PARAGRAPHS DO NOT, which is the brief
  // asking for two different things about two different boxes: "use the
  // available page width more effectively" and "do not stretch long
  // paragraphs across the entire screen".
  const measure = await page.evaluate(() => {
    const main = document.querySelector('.ui-main');
    const cs = getComputedStyle(main);
    const inner = main.getBoundingClientRect().width
      - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return {
      inner: Math.round(inner),
      band: Math.round(document.querySelector('.help-welcome').getBoundingClientRect().width),
      widestP: Math.round(Math.max(...[...document.querySelectorAll('.help p')]
        .map((n) => n.getBoundingClientRect().width))),
      gaps: [...document.querySelectorAll('.help > * + *')]
        .map((n) => Math.round(parseFloat(getComputedStyle(n).marginTop))),
    };
  });
  ok(measure.band === measure.inner,
     `the bands fill the content column -> band ${measure.band} of ${measure.inner}`);
  ok(measure.widestP < measure.inner * 0.75,
     `no paragraph is stretched across it -> widest ${measure.widestP} of ${measure.inner}`);
  ok(new Set(measure.gaps).size === 1,
     `one spacing step between sections -> ${[...new Set(measure.gaps)].join(', ')}`);

  /* ---------------- RESPONSIVE ---------------- */

  // The brief's own list: no unnecessary horizontal scrolling, responsive
  // cards, nothing outside its own container.
  const widths = [1672, 1440, 1280, 1152, 820, 390];
  const resp = [];
  for (const w of widths) {
    await open(w);
    const r = await page.evaluate(() => {
      const doc = document.documentElement;
      const cols = getComputedStyle(document.querySelector('.help-cards'))
        .gridTemplateColumns.split(' ').filter(Boolean).length;
      const band = document.querySelector('.help-contact').getBoundingClientRect();
      const btn = document.querySelector('.help-btn').getBoundingClientRect();
      return {
        over: doc.scrollWidth - doc.clientWidth,
        cols,
        btnIn: Math.round(btn.right) <= Math.round(band.right) + 1
            && Math.round(btn.left) >= Math.round(band.left) - 1,
      };
    });
    resp.push({ w, ...r });
  }
  ok(resp.every((r) => r.over <= 0),
     'no sideways scroll at any width -> '
     + resp.map((r) => `${r.w}:${r.over}`).join(' '));
  ok(resp.every((r) => r.btnIn),
     'the contact button stays inside its band at every width');
  ok(resp[0].cols === 3 && resp[resp.length - 1].cols === 1,
     'the Getting started cards drop from three columns to one -> '
     + resp.map((r) => `${r.w}:${r.cols}`).join(' '));

  /* ---------------- THE PAGE ASKS FOR NOTHING IT DOES NOT GET ---------- */

  await open();
  // NO FILE IN assets/artkit/illustrations/. The glyphs are drawn inline in
  // the Back control's own spec, deliberately: tests/artkit-ui.js counts that
  // folder against the registry records naming one, so a sixteenth file with
  // no template behind it would fail that suite.
  const art = await page.evaluate(() => ({
    imgs: document.querySelectorAll('.help img').length,
    svgs: document.querySelectorAll('.help svg').length,
    specs: [...document.querySelectorAll('.help svg')].map((s) => [
      s.getAttribute('viewBox'), s.getAttribute('fill'),
      s.getAttribute('stroke'), s.getAttribute('stroke-width'),
      s.getAttribute('aria-hidden'),
    ].join('|')),
  }));
  ok(art.imgs === 0, `the Help page loads no illustration file -> ${art.imgs} <img>`);
  ok(art.svgs > 0 && art.specs.every((s) =>
     s === '0 0 24 24|none|currentColor|2|true'),
     `every glyph is drawn in the Back control's spec -> `
     + [...new Set(art.specs)].join(' AND '));
  ok(!bad.length, `every request answered${bad.length ? ' -> ' + bad.join('; ') : ''}`);

  /* --------------- THE THREE CLAIMS THAT COULD GO STALE --------------- */

  // Checked against the SOURCE, not against the sentence: the page says these
  // two things, and the suite fails when the application stops making them
  // true -- which is when the copy needs rewriting, not before.
  const text = await page.evaluate(() =>
    document.querySelector('.help').textContent.replace(/\s+/g, ' '));

  const carousel = await (await page.request.get(BASE + '/assets/carousel.js')).text();
  const food = await (await page.request.get(BASE + '/social-templates/food/carousel.js')).text();
  const offByDefault = /duplicate:\s*false[\s\S]{0,40}reorder:\s*false/.test(carousel);
  const foodOn = /duplicate:\s*true/.test(food) && /reorder:\s*true/.test(food);
  ok(offByDefault && foodOn,
     'duplicate and reorder are still off by default and on in TODAY Food only');
  ok(/TODAY Food.{0,40}only|only.{0,60}TODAY Food/i.test(text),
     'and the page still says so');

  const pages = [
    ['social-templates/social-card', true], ['social-templates/food', true],
    ['social-templates/jenna-sheinelle', true], ['social-templates/franchises', true],
    ['split-image', false], ['editorial-templates/trivia-tease', false],
    ['editorial-templates/word-explain', false],
    ['editorial-templates/tease-image-branding-kit', false],
    ['editorial-templates/calendar', false],
  ];
  const saves = [];
  for (const [p, want] of pages) {
    const html = await (await page.request.get(`${BASE}/${p}/index.html`)).text();
    if (/assets\/store\.js/.test(html) !== want) saves.push(p);
  }
  ok(!saves.length,
     'the four carousel workspaces save and the other five tools do not'
     + `${saves.length ? ' -> changed: ' + saves.join(', ') : ''}`);
  ok(/do not save at all/i.test(text), 'and the page still says so');

  // EVERY TEMPLATE OFFERS ITS OWN GROUNDS, which the page now says in those
  // words. It said the colours were "TODAY only" until Jenna & Sheinelle was
  // given four of its own -- strictly true of the six FILES and misleading
  // about the feature -- so the count per brand is read off the records
  // rather than off the sentence. `BRAND.backgrounds` or, for the unbranded
  // page, the six: three numbers, and the copy names all three.
  const counts = {};
  // TODAY is the UNBRANDED page and has no record, so its six are the literal
  // fallback in the engine itself.
  const engine = await (await page.request.get(
    `${BASE}/social-templates/social-card/app.js`)).text();
  const fallback = engine.match(/BACKGROUNDS = BRAND\.backgrounds \|\| \(BRAND\.key \? \[\] : \[([\s\S]*?)\]\)/);
  counts.TODAY = fallback ? (fallback[1].match(/key:/g) || []).length : -1;
  for (const [p, key] of [['jenna-sheinelle', 'Jenna'], ['franchises', 'Franchises']]) {
    const js = await (await page.request.get(
      `${BASE}/social-templates/${p}/brand.js`)).text();
    const m = js.match(/backgrounds:\s*\[([\s\S]*?)\]/);
    counts[key] = m ? (m[1].match(/key:/g) || []).length : 0;
  }
  ok(counts.TODAY === 6 && counts.Jenna === 4 && counts.Franchises === 0,
     `six, four and none -> TODAY ${counts.TODAY}, Jenna ${counts.Jenna}, `
     + `Franchises ${counts.Franchises}`);
  ok(/six supplied backgrounds/i.test(text) && /four solid colours/i.test(text)
     && /Commercial Break templates have none/i.test(text),
     'and the page names all three rather than saying "TODAY only"');

  // ---- THE PANEL IS THREE TABS ON THREE PAGES AND NOT ON FOOD
  // The page says so by name, and that is exactly the kind of claim this
  // suite exists to keep honest: read off the MARKUP of the four
  // workspaces, so it fails when the application moves rather than when the
  // sentence is reworded.
  const panels = {};
  for (const [key, path] of [
    ['TODAY', 'social-templates/social-card'],
    ['Jenna', 'social-templates/jenna-sheinelle'],
    ['Franchises', 'social-templates/franchises'],
    ['Food', 'social-templates/food'],
  ]) {
    const html = await (await page.request.get(`${BASE}/${path}/index.html`)).text();
    const strip = html.match(/id="toolsTabs"[\s\S]*?<\/div>/);
    panels[key] = {
      inspector: /class="card-tools is-inspector"/.test(html),
      tabs: strip ? [...strip[0].matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]) : [],
    };
  }
  ok(['TODAY', 'Jenna', 'Franchises'].every((k) => panels[k].inspector
       && panels[k].tabs.join(',') === 'background,text,elements'),
     'three tabs named Background, Text and Elements on the three Builder pages '
     + `-> ${['TODAY', 'Jenna', 'Franchises'].map((k) => k + ' [' + panels[k].tabs + ']').join(', ')}`);
  ok(!panels.Food.inspector && !panels.Food.tabs.length,
     'and TODAY Food keeps its one list, which the page says in those words');
  ok(/Customize/.test(text) && /Background/.test(text) && /Elements/.test(text),
     'and the page names the panel and its tabs');

  ok(!errs.length, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
