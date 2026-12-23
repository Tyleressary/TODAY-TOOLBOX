/* GLOBAL TEMPLATE SEARCH, in one file so the library pages and the editing
   workspaces run the SAME code rather than two copies that drift. The
   library's shell calls `mount()`; a workspace carries an empty
   `<div id="appSearch">` in its bar and this file fills it on its own, so a
   workspace needs no init of its own and no shell.

   IT IS THE REGISTRY'S SEARCH, not its own: `ArtkitRegistry.search()` does
   the matching and the scoring, and this file is the control around it.
   Adding a keyword is still one record.

   A WORKSPACE LOADS THIS AND `registry.js` AND NOTHING ELSE. It must never
   pull in the shell, which would build a sidebar over an editing page -- the
   two are separate files for exactly that reason. */
(function () {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function glass() {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('cx', '11'); c.setAttribute('cy', '11'); c.setAttribute('r', '7');
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', 'M16.2 16.2 21 21');
    svg.appendChild(c); svg.appendChild(p);
    return svg;
  }

  /* `root` is the page's own prefix to the site root; `id` keeps the input's
     id unique when a page could ever hold two. */
  function mount(opts) {
    const R = window.ArtkitRegistry;
    if (!R) return null;
    const root = (opts && opts.root) || '';
    const id = (opts && opts.id) || 'templateSearch';

    const box = el('div', 'ui-search');
    const field = el('div', 'ui-search-field');

    const input = el('input');
    input.type = 'search';
    input.id = id;
    input.placeholder = 'Search templates...';
    input.setAttribute('aria-label', 'Search templates');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id + 'Results');

    const clear = el('button', 'ui-search-clear');
    clear.type = 'button';
    clear.setAttribute('aria-label', 'Clear search');
    clear.textContent = '\u00d7';

    field.appendChild(glass());
    field.appendChild(input);
    field.appendChild(clear);

    const results = el('div', 'ui-results');
    results.id = id + 'Results';
    results.setAttribute('role', 'listbox');

    box.appendChild(field);
    box.appendChild(results);

    let activeIndex = -1;

    const close = () => {
      box.classList.remove('is-open');
      input.setAttribute('aria-expanded', 'false');
      activeIndex = -1;
    };

    function row(r, i) {
      const t = r.item;
      const soon = t.status === 'soon';
      // A `soon` result is a SPAN, never an anchor -- the same mechanism the
      // cards use, so a template that is not built cannot be opened from
      // search either, however it is reached.
      const n = el(soon ? 'span' : 'a', 'ui-result' + (soon ? ' is-soon' : ''));
      if (!soon) n.href = R.url(t.href, root);
      n.setAttribute('role', 'option');
      n.setAttribute('aria-selected', 'false');
      n.dataset.index = String(i);

      // The swatch is the colour cue that ties a result to its card, and it
      // carries that card's own drawing when there is one. GUARDED on the
      // record: a template with no supplied artwork keeps the tint alone
      // rather than requesting a file that is not there.
      const art = el('span', 'ui-result-art t-' + (t.tint || 'peach'));
      if (t.art) {
        const img = el('img');
        img.src = root + 'assets/artkit/illustrations/' + t.art + '.svg';
        img.alt = '';
        art.appendChild(img);
      }

      const text = el('span', 'ui-result-text');
      text.appendChild(el('span', 'ui-result-name', t.name));
      // EVERY RESULT SAYS WHERE IT LIVES, which is what makes a name like
      // "TODAY" answerable: there is one on the Social shelf and a TODAY.com
      // section, and the line under the name tells them apart.
      text.appendChild(el('span', 'ui-result-where', r.section ? r.section.name : ''));

      n.appendChild(art);
      n.appendChild(text);
      if (soon) n.appendChild(el('span', 'ui-result-soon', 'Coming soon'));
      return n;
    }

    function run(q) {
      const query = String(q == null ? input.value : q).trim();
      box.classList.toggle('has-query', !!query);
      results.textContent = '';
      activeIndex = -1;
      if (!query) { close(); return; }
      const found = R.search(query, 8);
      if (!found.length) {
        // A USEFUL NO-RESULTS STATE: it names what was searched for, so the
        // writer can see the query was read rather than wonder whether the
        // field is working at all.
        const none = el('p', 'ui-no-results');
        none.textContent = 'No templates match \u201c' + query + '\u201d.';
        results.appendChild(none);
      } else {
        found.forEach((r, i) => results.appendChild(row(r, i)));
      }
      box.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
    }

    function highlight(i) {
      const rows = [...results.querySelectorAll('.ui-result')];
      if (!rows.length) return;
      activeIndex = (i + rows.length) % rows.length;
      rows.forEach((n, k) => {
        const on = k === activeIndex;
        n.classList.toggle('is-active', on);
        n.setAttribute('aria-selected', String(on));
        if (on) n.scrollIntoView({ block: 'nearest' });
      });
    }

    input.addEventListener('input', () => run());
    input.addEventListener('focus', () => { if (input.value.trim()) run(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (input.value) { input.value = ''; run(); }
        else { close(); input.blur(); }
        return;
      }
      const rows = [...results.querySelectorAll('.ui-result')];
      if (e.key === 'ArrowDown') { e.preventDefault(); highlight(activeIndex + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(activeIndex - 1); }
      else if (e.key === 'Enter') {
        // With nothing highlighted, Enter takes the FIRST result, which is
        // what someone who typed a name and pressed return meant. A `soon`
        // row has no href and nothing happens, as it should.
        const n = rows[activeIndex >= 0 ? activeIndex : 0];
        if (n && n.href) { e.preventDefault(); window.location.href = n.href; }
      }
    });
    clear.addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(); });

    return { node: box, input, run, close };
  }

  window.ArtkitSearch = { mount };

  /* SELF-MOUNTING, for a workspace. A page that wants search in its own bar
     puts an empty `<div id="appSearch">` there and loads this file; nothing
     else is needed and no engine is touched. The library's shell calls
     mount() itself instead, because it is placing the field in a header it
     is building. */
  function auto() {
    const slot = document.getElementById('appSearch');
    if (!slot || slot.dataset.ready) return;
    const made = mount({ root: slot.dataset.root || '', id: 'templateSearch' });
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
