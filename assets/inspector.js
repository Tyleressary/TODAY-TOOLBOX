/* ===================================================================
   THE ARTKIT DESIGN INSPECTOR -- the tab strip's behaviour
   ===================================================================

   Shared by the three workspaces that run `social-card/app.js`, so the
   component is written once and a future template gets it by adding the
   strip and one attribute per control. It SELF-WIRES on DOMContentLoaded,
   the rule `assets/export-ui.js` and `assets/artkit/back.js` already
   follow, which is what let this ship without an engine being touched or a
   page needing an init call.

   WHAT IT OWNS, and nothing else: which tab is active, which tabs have
   anything in them for the selected card, and the divider under the last
   visible row. It NEVER writes the `hidden` attribute -- `syncStyleBar()`
   in `assets/carousel.js` owns that, and two writers on one attribute is
   the `data-brand-off` regression this repository already records. The tab
   filter is CSS on `data-tab`; see `assets/inspector.css`.

   SETTINGS SURVIVE A TAB CHANGE BY CONSTRUCTION. Nothing is destroyed,
   rebuilt or re-read on a tab click: the groups are all in the document
   the whole time and the tab only changes which of them are drawn. There
   is no state to preserve, so there is no code that could fail to
   preserve it.
   =================================================================== */

(function () {
  'use strict';

  var TABS = ['background', 'text', 'elements'];

  var slot = null;
  var strip = null;
  var active = TABS[0];

  // Every group the SELECTED CARD has, whichever panel it lives in.
  // `hidden` is carousel.js's answer to "does this group belong to this
  // card", and a panel's own `hidden` answers it for a whole style at
  // once, so both are consulted -- the same pair every suite reads.
  function liveGroups() {
    if (!slot) return [];
    return [].slice.call(slot.querySelectorAll('.control-group')).filter(function (g) {
      if (g.hidden) return false;
      var p = g.closest('.tool-panel');
      return !(p && p.hidden);
    });
  }

  function tabsOf(g) {
    return (g.getAttribute('data-tab') || '').split(/\s+/).filter(Boolean);
  }

  // Which tabs have anything in them for the card on screen.
  function filled() {
    var live = liveGroups();
    var out = {};
    TABS.forEach(function (t) {
      out[t] = live.some(function (g) { return tabsOf(g).indexOf(t) >= 0; });
    });
    return out;
  }

  /* ---------- the one pass that redraws the strip ---------- */

  // Called on a tab click and after every render, because the set of live
  // groups moves with the selected card and with the conditional rows.
  function sync() {
    if (!slot || !strip) return;
    var has = filled();

    // A TAB WITH NOTHING IN IT IS NOT SHOWN. A Commercial Break Discussion
    // card carries only Colour and Emphasis, so it has no Elements tab --
    // a control with no answers can only make the card wrong, which is the
    // rule the meme card's Align and the Franchise select already follow.
    [].slice.call(strip.children).forEach(function (b) {
      b.classList.toggle('is-empty', !has[b.dataset.tab]);
    });

    // IF THE TAB YOU ARE ON EMPTIES, the first one with something in it
    // takes over -- switching to a Discussion card from Elements must not
    // leave the panel blank.
    if (!has[active]) {
      var first = TABS.filter(function (t) { return has[t]; })[0];
      if (first) active = first;
    }

    slot.setAttribute('data-tab', active);
    [].slice.call(strip.children).forEach(function (b) {
      var on = b.dataset.tab === active;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });

    // THE LAST VISIBLE ROW LOSES ITS DIVIDER, and it is marked here rather
    // than by `:last-child` for a structural reason: the style panels are
    // `display: contents`, so the last row is the last child of whichever
    // panel happens to hold it, and no CSS selector can see across them.
    //
    // IT IS THE LAST ROW DRAWN, not the last in the document, and the two
    // are genuinely different here: the groups carry the `order` properties
    // that laid out the old grid, so a headline card's Elements tab reads
    // Logo, Bubbles, Inset image, Social comment while Bubbles is last in
    // the DOM. Measured by watching the divider stay under Social comment
    // while `is-last` sat on Bubbles. So it is read off the RENDERED
    // position -- what was drawn, not what was stored, which is this
    // repository's own standing rule.
    var shown = liveGroups().filter(function (g) { return tabsOf(g).indexOf(active) >= 0; });
    [].slice.call(slot.querySelectorAll('.control-group.is-last')).forEach(function (g) {
      g.classList.remove('is-last');
    });
    if (shown.length) {
      shown.sort(function (a, b) {
        return a.getBoundingClientRect().top - b.getBoundingClientRect().top;
      });
      shown[shown.length - 1].classList.add('is-last');
    }
  }

  function show(tab) {
    if (TABS.indexOf(tab) < 0) return;
    active = tab;
    sync();
  }

  /* ---------- wiring ---------- */

  function mount() {
    slot = document.getElementById('toolsSlot');
    strip = document.getElementById('toolsTabs');
    if (!slot || !strip) return;

    [].slice.call(strip.children).forEach(function (b) {
      b.addEventListener('click', function () { show(b.dataset.tab); });
    });

    // Left and right walk the strip, which is what a tablist is expected
    // to do from the keyboard; empty tabs are stepped over because they
    // are not on screen.
    strip.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var open = TABS.filter(function (t) {
        var b = strip.querySelector('[data-tab="' + t + '"]');
        return b && !b.classList.contains('is-empty');
      });
      var i = open.indexOf(active);
      if (i < 0) return;
      e.preventDefault();
      var next = open[(i + (e.key === 'ArrowRight' ? 1 : open.length - 1)) % open.length];
      show(next);
      var btn = strip.querySelector('[data-tab="' + next + '"]');
      if (btn) btn.focus();
    });

    // THE STRIP IS RECOMPUTED FROM THE SIGNAL IT ACTUALLY DEPENDS ON,
    // which is the `hidden` attribute: `syncStyleBar()` writes it when the
    // selected card changes, and the engine writes it for the conditional
    // rows. An observer on that one attribute is independent of any hook,
    // so it cannot be clobbered and cannot clobber anything.
    //
    // `window.__cardRendered` would have been the obvious signal and is
    // the WRONG one: it is a FUNCTION SLOT that `social-card/carousel.js`
    // assigns, not an event, so listening for it never fires and taking it
    // would have stolen the thumbnails' own refresh. Recorded because it
    // is an easy second mistake to make.
    //
    // The filter is deliberate: this pass writes `class` and
    // `aria-selected` and never `hidden`, so there is no loop to guard.
    var obs = new MutationObserver(function () { sync(); });
    obs.observe(slot, { attributes: true, subtree: true, attributeFilter: ['hidden'] });

    // Nothing guarantees a render has happened by the time this runs, so
    // the first pass is taken here and again once the engine is up.
    sync();
    setTimeout(sync, 60);
    setTimeout(sync, 400);
  }

  // The suite drives the real control rather than the state behind it, so
  // a tab that cannot be reached by a click fails a test. `tabOf` is what
  // lets a check select the tab a control lives in without a table of its
  // own going stale beside the markup's.
  window.__inspector = {
    tabs: TABS,
    show: show,
    sync: sync,
    get active() { return active; },
    filled: filled,
    tabOf: function (sel) {
      var el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      var g = el && el.closest ? el.closest('.control-group') : null;
      return g ? tabsOf(g)[0] || null : null;
    },
    // Select the tab holding a control, so a suite can click it.
    reveal: function (sel) {
      var t = window.__inspector.tabOf(sel);
      if (t) show(t);
      return t;
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
