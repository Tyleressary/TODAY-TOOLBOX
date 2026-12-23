/* THE APPLICATION SHELL -- the header, the sidebar, the breadcrumb, the page
   title, the card grid and the global search, built ONCE here for every
   library page from `ArtkitRegistry`.

   THIS REVERSES A RULE THIS REPOSITORY RECORDED, deliberately and with its
   reason. The landing pages' markup used to be written into each page, so
   that a page with no canvas needed no JavaScript to show its own header.
   The brief asks for a registry that generates the cards, the navigation and
   the search, and for adding a template not to mean editing several
   unrelated pages -- and the search cannot work without script in any case.
   So the shell is generated, every page is three lines of markup, and the
   old rule is superseded rather than quietly broken.

   A page says three things and nothing else: its root prefix, which section
   it is on, and its title. Everything else is read from the registry.

       <body class="artkit-ui" data-root="../" data-section="social">

   THE ROOT PREFIX IS THE PAGE'S OWN. Hrefs in the registry are stored
   relative to the site root and GitHub Pages serves this repository under a
   project subpath, so an absolute path would 404. Each page declares how far
   down it sits and the shell joins the two -- one place does that arithmetic.
*/
(function () {
  'use strict';

  const R = window.ArtkitRegistry;
  if (!R) return;
  let search = null;

  const SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- the sidebar carries no icons ----------
     THE CARD ILLUSTRATIONS ARE BACK -- a supplied set, drawn properly and
     named by destination -- and the SIDEBAR'S ICONS ARE NOT. The six I drew
     came out with them and nothing has replaced them, so the navigation is
     its labels alone and the `icon` field stays on each section record as
     the slot a supplied set would fill.
     IT IS A DEVIATION FROM THE BRIEF, whose section 4 asks for an icon
     beside each destination. It was asked for and is recorded in CLAUDE.md
     as a decision, so do not read the brief later and "fix" it back by
     drawing six more. */

  function arrow() {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 38 20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', 'ui-card-arrow');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const d = document.createElementNS(SVGNS, 'path');
    d.setAttribute('d', 'M2 10h32M26 3l8 7-8 7');
    svg.appendChild(d);
    return svg;
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  /* ---------- the page's own three facts ---------- */
  const body = document.body;
  const ROOT = body.dataset.root || '';
  const SECTION = body.dataset.section || 'home';
  const at = (href) => R.url(href, ROOT);

  /* ---------- header ---------- */

  function buildHeader() {
    const head = el('header', 'ui-header');

    // THE LOCKUP IS THE HEADING and is a link home on every page but the
    // home page itself, which is already there -- a link to the page you
    // are on is a control that does nothing.
    const brand = el('h1', 'ui-brand');
    const img = el('img');
    img.src = ROOT + 'assets/artkit/artkit-logo.png?v=1';
    img.alt = 'TODAY Artkit';
    if (SECTION === 'home') {
      brand.appendChild(img);
    } else {
      const a = el('a');
      a.href = at('index.html');
      a.title = 'Artkit home';
      a.appendChild(img);
      brand.appendChild(a);
    }
    head.appendChild(brand);
    head.appendChild(buildSearch());
    return head;
  }

  /* ---------- search ---------- */

  // THE SEARCH IS assets/artkit/search.js, shared with the workspaces' own
  // bar so the two run one implementation rather than two that drift. This
  // file only decides WHERE it goes.
  function buildSearch() {
    const made = window.ArtkitSearch
      ? window.ArtkitSearch.mount({ root: ROOT, id: 'templateSearch' })
      : null;
    search = made;
    return made ? made.node : document.createElement('div');
  }

  /* ---------- sidebar ---------- */

  function buildSide() {
    const side = el('nav', 'ui-side');
    side.setAttribute('aria-label', 'Sections');

    const list = el('div', 'ui-nav');
    for (const s of R.sections) {
      list.appendChild(navItem(s, s.key === SECTION));
    }
    side.appendChild(list);

    const foot = el('div', 'ui-side-foot');
    foot.appendChild(navItem(
      { key: 'help', name: 'Help', icon: 'help', href: 'help/index.html' },
      SECTION === 'help'));
    side.appendChild(foot);
    return side;
  }

  function navItem(s, active) {
    const soon = s.status === 'soon';
    const node = el(soon || !s.href ? 'span' : 'a',
      'ui-nav-item' + (active ? ' is-active' : '') + (soon ? ' is-soon' : ''));
    if (!soon && s.href) node.href = at(s.href);
    if (active) node.setAttribute('aria-current', 'page');
    if (soon) {
      node.setAttribute('aria-disabled', 'true');
      node.title = s.name + ' \u2014 coming soon';
    }
    node.appendChild(el('span', 'ui-nav-label', s.name));
    return node;
  }

  /* ---------- the content ---------- */

  function buildMain() {
    const main = el('main', 'ui-main');
    main.id = 'main';

    const sec = R.section(SECTION);
    const home = SECTION === 'home';

    // BREADCRUMBS ON SUBPAGES ONLY. The home page IS "Template library", so
    // a crumb there would name the page you are standing on twice.
    const crumbName = sec ? sec.name : (SECTION === 'help' ? 'Help' : null);
    if (!home && crumbName) {
      const nav = el('nav', 'ui-crumbs');
      nav.setAttribute('aria-label', 'Breadcrumb');
      const up = el('a', null, 'Template library');
      up.href = at('index.html');
      nav.appendChild(up);
      nav.appendChild(el('span', 'ui-crumb-sep', ' / '));
      const here = el('span', null, crumbName);
      here.setAttribute('aria-current', 'page');
      nav.appendChild(here);
      main.appendChild(nav);
    }

    main.appendChild(el('h2', 'ui-title',
      home ? 'Template library'
        : sec ? sec.name
        : SECTION === 'help' ? 'Help'
        : 'Templates'));

    // A PAGE MAY CARRY ITS OWN CONTENT instead of a grid, by putting it in
    // an element marked `data-ui-content`. That is what lets the shell serve
    // a page that is not a shelf of templates -- Help is the first -- without
    // either forking the shell or inventing a card for something that is not
    // a tool. The element is MOVED rather than copied, so there is one copy
    // in the document and nothing to keep in step.
    const own = document.querySelector('[data-ui-content]');
    if (own) {
      own.removeAttribute('hidden');
      main.appendChild(own);
      return main;
    }

    const cards = R.bySection(SECTION);
    // THREE COLUMNS WHEN THERE ARE MORE THAN FOUR, which is the references'
    // own rule read off their grids rather than a flag per page: four cards
    // sit two-by-two and six sit three-by-two.
    const grid = el('ul', 'ui-grid' + (cards.length > 4 ? ' is-three' : ''));
    for (const t of cards) grid.appendChild(cardFor(t));
    main.appendChild(grid);
    return main;
  }

  function cardFor(t) {
    const li = el('li');
    const soon = t.status === 'soon';
    // THE WHOLE CARD IS THE CONTROL, not the title and not the arrow.
    const card = el(soon ? 'span' : 'a',
      'ui-card t-' + (t.tint || 'peach') + (soon ? ' is-soon' : ''));
    if (!soon) card.href = at(t.href);
    if (soon) card.setAttribute('aria-disabled', 'true');

    const text = el('div', 'ui-card-text');
    text.appendChild(el('h3', 'ui-card-title', t.name));
    if (soon) text.appendChild(el('span', 'ui-card-soon', 'Coming soon'));
    else text.appendChild(arrow());

    card.appendChild(text);
    // GUARDED ON THE RECORD CARRYING ONE. The supplied set is fourteen
    // drawings against fifteen cards, so a record without `art` renders a
    // card with no illustration rather than requesting a file that is not
    // there -- and the same guard is what let the whole set be out at once
    // while stronger designs were being made.
    if (t.art) {
      const art = el('img', 'ui-card-art');
      art.src = ROOT + 'assets/artkit/illustrations/' + t.art + '.svg';
      art.alt = '';
      art.setAttribute('aria-hidden', 'true');
      card.appendChild(art);
    }
    li.appendChild(card);
    return li;
  }

  /* ---------- assembly ---------- */

  function build() {
    const shell = el('div', 'ui-shell');
    shell.appendChild(buildHeader());
    shell.appendChild(buildSide());
    shell.appendChild(buildMain());
    body.insertBefore(shell, body.firstChild);
    body.dataset.shell = 'ready';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }

  window.ArtkitShell = {
    search: (q) => search && search.run(q),
    close: () => search && search.close(),
  };
})();
