/* THE TEMPLATE REGISTRY -- the one source of truth for what Artkit holds and
   where it lives. The sidebar, every library page's cards, the breadcrumbs and
   the global search all read THIS and nothing else, which is the whole point:
   adding a template is one record here, and it appears in its library, in the
   navigation and in search with no page edited.

   HREFS ARE ROOT-RELATIVE and never absolute. GitHub Pages serves this repo
   under a project subpath, so a leading slash would resolve to the user site's
   root and 404; and the same record has to work from the home page, from a
   library one directory down and from a workspace two down. Each page declares
   its own prefix (`data-root` on <html>) and the shell joins the two. One
   accessor, `ArtkitRegistry.url(href, root)`, so no page does its own string
   arithmetic.

   FOLDER NAMES ARE NOT THE DISPLAY NAMES, deliberately. `editorial-templates/`
   is TODAY.com on screen and `social-templates/social-card/` is TODAY; the
   export filename prefixes, the internal identifiers and every comment still
   say the old names, because a mechanical rename would change the file every
   export is called and bury the change that mattered. That is this
   repository's standing rule and it holds here.

   STATUS IS `ready` OR `soon`, and a `soon` record carries no href at all --
   not an href the shell declines to use. With nothing to link to there is
   nothing to click, nothing for Tab to reach, nothing to open in a new tab and
   nothing to drag to the address bar, with no JavaScript and no empty page
   invented to link to. That is the mechanism the landing pages already used
   for a tile that is announced but not built, and `tests/artkit-ui.js` checks
   the mechanism rather than the look. */
(function () {
  'use strict';

  // THE SECTIONS are the sidebar, in its order. `key` is what a page names to
  // say which one it is on; `href` is its library page. A section with no
  // template behind it yet is `soon` and carries no href, exactly as a
  // template does -- the sidebar then renders it disabled rather than as a
  // link to an empty page.
  const SECTIONS = [
    { key: 'home', name: 'Home', icon: 'home', href: 'index.html' },
    { key: 'today', name: 'TODAY.com', icon: 'article',
      href: 'editorial-templates/index.html' },
    { key: 'social', name: 'Social', icon: 'phone',
      href: 'social-templates/index.html' },
    { key: 'start', name: 'Start TODAY', icon: 'pulse',
      href: 'start-today/index.html' },
    // No tool of its own yet. Live in the references, but a card that cannot
    // be opened is better than one that opens on nothing, so it is `soon`
    // until it has something to show.
    { key: 'podcasts', name: 'TODAY Podcasts', icon: 'mic', status: 'soon' },
  ];

  // THE TEMPLATES. `parent` is the section key, `tint` names a swatch in the
  // shell's palette and `art` an SVG in assets/artkit/illustrations/.
  // `keywords` is what search matches beyond the name -- the words a writer
  // would actually type, including the brand, the franchise and the thing
  // they are trying to make.
  // `art` NAMES A SUPPLIED FILE and is OPTIONAL: the drawings are named by
  // destination by whoever drew them, and the registry takes those names
  // verbatim so a resupplied file drops in with nothing edited. A record
  // with no `art` renders a card with no illustration.
  const TEMPLATES = [
    /* ---- the four category cards on the home page ---- */
    { id: 'today', name: 'TODAY.com', parent: 'home', order: 1,
      href: 'editorial-templates/index.html', tint: 'peach', art: 'today-com',
      keywords: ['editorial', 'article', 'web', 'dotcom', 'today.com'] },
    { id: 'social', name: 'Social', parent: 'home', order: 2,
      href: 'social-templates/index.html', tint: 'yellow', art: 'social',
      keywords: ['instagram', 'post', 'story', 'carousel', 'feed'] },
    { id: 'start', name: 'Start TODAY', parent: 'home', order: 3,
      href: 'start-today/index.html', tint: 'mint', art: 'start-today',
      keywords: ['fitness', 'health', 'challenge', 'walk', 'workout'] },
    { id: 'podcasts', name: 'TODAY Podcasts', parent: 'home', order: 4,
      status: 'soon', tint: 'lavender', art: 'today-podcasts',
      keywords: ['audio', 'episode', 'show', 'listen'] },

    /* ---- TODAY.com ---- */
    { id: 'split-image', name: 'Split image template', parent: 'today', order: 1,
      href: 'split-image/index.html', tint: 'lavender', art: 'split-image',
      keywords: ['split', 'two', 'side by side', 'compare', 'before after'] },
    { id: 'trivia', name: 'Trivia template', parent: 'today', order: 2,
      href: 'editorial-templates/trivia-tease/index.html', tint: 'blue',
      art: 'trivia',
      keywords: ['quiz', 'question', 'answer', 'tease', 'game'] },
    { id: 'word', name: 'Word template', parent: 'today', order: 3,
      href: 'editorial-templates/word-explain/index.html', tint: 'coral',
      art: 'word',
      keywords: ['word', 'definition', 'explain', 'glossary', 'meaning'] },
    { id: 'tease-kit', name: 'Tease image branding kit', parent: 'today', order: 4,
      href: 'editorial-templates/tease-image-branding-kit/index.html',
      tint: 'mint', art: 'tease-image',
      keywords: ['tease', 'branding', 'kit', 'thumbnail', 'image'] },

    /* ---- Social ---- */
    { id: 'social-today', name: 'TODAY', parent: 'social', order: 1,
      href: 'social-templates/social-card/index.html', tint: 'blue',
      art: 'today',
      keywords: ['carousel', 'builder', 'headline', 'quote', 'text', 'meme',
                 'card', 'show'] },
    { id: 'food', name: 'TODAY Food', parent: 'social', order: 2,
      href: 'social-templates/food/index.html', tint: 'coral', art: 'today-food',
      keywords: ['food', 'recipe', 'cooking club', 'ingredients', 'cook',
                 'meal', 'dish', 'cover'] },
    { id: 'jenna', name: 'Jenna & Sheinelle', parent: 'social', order: 3,
      href: 'social-templates/jenna-sheinelle/index.html', tint: 'lavender',
      art: 'jenna-sheinelle',
      keywords: ['jenna', 'sheinelle', 'hoda', 'talk', 'conversation'] },
    { id: 'franchises', name: 'Franchises', parent: 'social', order: 4,
      href: 'social-templates/franchises/index.html', tint: 'yellow',
      art: 'franchises',
      keywords: ['commercial break', 'franchise', 'our 1 question', 'title',
                 'quote', 'discussion', 'series'] },
    { id: 'read-jenna', name: 'Read with Jenna', parent: 'social', order: 5,
      status: 'soon', tint: 'mint', art: 'read-with-jenna',
      keywords: ['book', 'club', 'reading', 'jenna bush hager'] },
    { id: 'parents', name: 'TODAY Parents', parent: 'social', order: 6,
      status: 'soon', tint: 'cream', art: 'today-parents',
      keywords: ['parents', 'family', 'kids', 'children'] },

    /* ---- Start TODAY ---- */
    // The Challenge Calendar is a fitness tool and belongs to this section,
    // which is also what gives the section a card. Its URL is unchanged --
    // it still lives under editorial-templates/ -- because moving the folder
    // would break every link anyone has saved.
    // NO `art`: the supplied set is fourteen drawings and this is the
    // fifteenth card, so it renders without one until a calendar arrives.
    // `art` is optional everywhere it is read, which is what makes that a
    // clean card rather than a request for a file that does not exist.
    { id: 'calendar', name: 'Challenge calendar template', parent: 'start',
      order: 1, href: 'editorial-templates/calendar/index.html',
      tint: 'mint', art: 'artkit-calendar',
      keywords: ['challenge', 'calendar', 'walk', 'month', 'plan', 'fitness',
                 'start today', 'workout'] },
  ];

  const bySection = (key) => TEMPLATES
    .filter((t) => t.parent === key)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const section = (key) => SECTIONS.find((s) => s.key === key) || null;

  // One place joins a page's own prefix to a stored href. A record with no
  // href is `soon` and returns null, so every caller has to deal with "there
  // is nowhere to go" rather than quietly linking to the page it is on.
  const url = (href, root) => (href ? (root || '') + href : null);

  // AND ONE PLACE BUILDS AN ILLUSTRATION'S URL, for the same reason: the
  // shell and the search field both draw the drawings, and a file REPLACED
  // at the same path is exactly the case a browser's cache gets wrong. The
  // version is bumped when the artwork is resupplied -- the `?v=` rule every
  // other local asset in this repository follows, applied to the one set
  // that was reaching the page without one. A record with no `art` returns
  // null, so both callers keep their existing guard.
  const ART_V = 2;
  const artUrl = (t, root) => (t && t.art
    ? (root || '') + 'assets/artkit/illustrations/' + t.art + '.svg?v=' + ART_V
    : null);

  // SEARCH, over the whole registry. It matches the name, the section the
  // record sits in and its keywords, so "recipe" reaches TODAY Food and
  // "Commercial Break" reaches Franchises without either word appearing in a
  // template's name. Scoring is deliberately simple: a name that starts with
  // the query beats one that contains it, which beats a keyword hit, and
  // ties fall back to the registry's own order. A `soon` record is NOT
  // filtered out -- it is returned with its status so the list can show it
  // and refuse to open it.
  function search(query, limit) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const t of TEMPLATES) {
      const name = t.name.toLowerCase();
      const sec = section(t.parent);
      const secName = sec ? sec.name.toLowerCase() : '';
      let score = 0;
      if (name === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if ((t.keywords || []).some((k) => k.toLowerCase() === q)) score = 55;
      else if ((t.keywords || []).some((k) => k.toLowerCase().startsWith(q))) score = 40;
      else if ((t.keywords || []).some((k) => k.toLowerCase().includes(q))) score = 30;
      else if (secName.includes(q)) score = 20;
      if (!score) continue;
      out.push({ item: t, score, section: sec });
    }
    out.sort((a, b) => b.score - a.score
      || (a.item.order || 0) - (b.item.order || 0)
      || a.item.name.localeCompare(b.item.name));
    return limit ? out.slice(0, limit) : out;
  }

  window.ArtkitRegistry = {
    sections: SECTIONS,
    templates: TEMPLATES,
    bySection,
    section,
    url,
    artUrl,
    search,
  };
})();
