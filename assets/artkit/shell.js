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

  /* ---------- icons ----------
     ONE VISUAL SYSTEM: every icon is drawn on the same 24x24 stage at the
     same 1.9 stroke, round caps and joins, so the rail reads as one set
     rather than as five drawings that happen to sit together. */
  const ICONS = {
    home: 'M3.6 10.2 12 3.6l8.4 6.6M5.7 8.8V19a1.2 1.2 0 0 0 1.2 1.2h10.2A1.2 1.2 0 0 0 18.3 19V8.8',
    article: 'M6 3h7.5L18 7.5V21H6zM13.2 3v5h4.6M9 12h6M9 15.6h6M9 19.2h3.5',
    phone: 'M8.2 2.8h7.6a1.6 1.6 0 0 1 1.6 1.6v15.2a1.6 1.6 0 0 1-1.6 1.6H8.2a1.6 1.6 0 0 1-1.6-1.6V4.4a1.6 1.6 0 0 1 1.6-1.6zM10.6 18.4h2.8',
    pulse: 'M2.5 12h3.6l2.2-6.4 3.6 12.8 2.4-8 1.6 3.2h5.6',
    mic: 'M12 3.2a2.9 2.9 0 0 1 2.9 2.9v5a2.9 2.9 0 1 1-5.8 0v-5A2.9 2.9 0 0 1 12 3.2zM6.4 11.2a5.6 5.6 0 0 0 11.2 0M12 16.8v4M9.2 20.8h5.6',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 1.9-2.4 3.5',
    helpDot: 'M12 17.1h.01',
  };

  function icon(name) {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const d = document.createElementNS(SVGNS, 'path');
    d.setAttribute('d', ICONS[name] || ICONS.home);
    svg.appendChild(d);
    if (name === 'help') {
      const dot = document.createElementNS(SVGNS, 'path');
      dot.setAttribute('d', ICONS.helpDot);
      svg.appendChild(dot);
    }
    return svg;
  }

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
    node.appendChild(icon(s.icon));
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

    const art = el('img', 'ui-card-art');
    art.src = ROOT + 'assets/artkit/illustrations/' + t.art + '.svg';
    art.alt = '';
    art.setAttribute('aria-hidden', 'true');

    card.appendChild(text);
    card.appendChild(art);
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
