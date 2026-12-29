/* THE BACK CONTROL, in one file for all nine workspaces.

   The bar already carries the lockup (itself a way home) and a round home
   icon, and neither returns you to where you came from: a writer who opens
   TODAY Food from the Social shelf, or reaches a workspace from search, has
   to use the browser's own button or start again from Home.

   IT IS NEVER A DEAD CONTROL AND NEVER LEAVES THE PRODUCT, which is the
   whole of the logic here:

   - `document.referrer` is tested against the SITE ROOT, derived from the
     slot's own `data-root` -- not against the origin. GitHub Pages serves
     this repository under a PROJECT SUBPATH, which is the same fact
     `ArtkitRegistry.url()` exists for, so a referrer of
     `https://<user>.github.io/` is OUTSIDE Artkit and must not be returned
     to. Inside, and with a history entry to go to, back is literally the
     last page you were on.
   - Otherwise -- a bookmark, a pasted link, a new tab, a link from
     somewhere else -- it goes to the SECTION SHELF THIS TEMPLATE SITS ON,
     resolved from the registry. That is derived rather than written into
     each page because a relative href would get two of the nine wrong:
     `split-image/` sits at the repository root and belongs to TODAY.com,
     and `editorial-templates/calendar/` belongs to Start TODAY rather than
     to the section its folder is named after. Adding a template is still
     one record.

   `history.length > 1` is part of the first test rather than an extra
   nicety: a tab opened with target=_blank carries a referrer and has
   nothing to go back to, and `history.back()` there would do nothing at
   all. The title then says where the button WILL go, so the control never
   lies.

   It SELF-WIRES on DOMContentLoaded like `assets/export-ui.js` and
   self-mounts like `ArtkitSearch.mount()`, so no engine is touched and no
   page needs an init call. One place draws the glyph and one place decides
   the destination, so a supplied icon later is one edit rather than nine. */
(function () {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';

  /* DRAWN, exactly as the search field's magnifier is drawn two elements
     along in the same bar: a 24 viewBox, `fill: none`, `currentColor` at
     width 2 with round ends, and `aria-hidden` because the button carries
     the label. The supplied PNG set stays the three files it is -- nothing
     is recoloured and nothing is invented beyond one path. */
  function chevron() {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '19');
    svg.setAttribute('height', '19');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', 'M15 5 8 12l7 7');
    svg.appendChild(p);
    return svg;
  }

  /* The absolute URL of the site root, from the page's own prefix. `./` is
     the home page's own value and resolves to the directory it is in. */
  const siteRoot = (root) => new URL(root || './', window.location.href).href;

  /* Is the page we came from one of ours? A referrer equal to this page is
     a reload or a self-link and is NOT history worth offering: the test is
     deliberately strict, because the cost of getting it wrong is leaving
     the product. */
  function fromArtkit(root) {
    const ref = document.referrer;
    if (!ref) return false;
    if (ref === window.location.href) return false;
    return ref.indexOf(siteRoot(root)) === 0;
  }

  /* THE TEMPLATE RECORD FOR THIS PAGE, matched by resolved path rather than
     by a name the page would have to declare. A directory URL with no
     `index.html` on it is matched too, because that is a legal way to reach
     every one of these pages. */
  function templateHere(R, root) {
    let here = window.location.pathname;
    if (here.charAt(here.length - 1) === '/') here += 'index.html';
    for (const t of R.templates) {
      const u = R.url(t.href, root);
      if (!u) continue;
      if (new URL(u, window.location.href).pathname === here) return t;
    }
    return null;
  }

  /* Where back goes when there is no in-Artkit history: this template's own
     shelf, or the Artkit home when nothing in the registry claims the page
     or the section it names has no library page of its own. */
  function fallback(R, root) {
    const t = templateHere(R, root);
    const sec = t ? R.section(t.parent) : null;
    const href = sec && sec.href ? R.url(sec.href, root) : null;
    return {
      href: href || R.url('index.html', root),
      name: href && sec ? sec.name : 'Artkit home',
    };
  }

  function mount(opts) {
    const R = window.ArtkitRegistry;
    if (!R) return null;
    const root = (opts && opts.root) || '';

    /* A BUTTON, not an anchor: the destination is not known until it is
       pressed, and an href would have to claim one of the two answers.
       Tab reaches it and `:focus-visible` already gives it the one ring. */
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'app-back';
    btn.id = 'appBackBtn';
    btn.appendChild(chevron());

    /* THE LABEL SAYS WHAT IT WILL DO, decided at load because the referrer
       and the history length are both known then. */
    const useHistory = fromArtkit(root) && window.history.length > 1;
    const to = fallback(R, root);
    const label = useHistory ? 'Back' : 'Back to ' + to.name;
    btn.title = label;
    btn.setAttribute('aria-label', label);

    btn.addEventListener('click', () => {
      if (useHistory) window.history.back();
      else window.location.href = to.href;
    });

    return { node: btn, useHistory, href: to.href, label };
  }

  window.ArtkitBack = { mount };

  function auto() {
    const slot = document.getElementById('appBack');
    if (!slot || slot.dataset.ready) return;
    const made = mount({ root: slot.dataset.root || '' });
    if (!made) return;
    slot.appendChild(made.node);
    slot.dataset.ready = '1';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', auto);
  } else {
    auto();
  }
})();
