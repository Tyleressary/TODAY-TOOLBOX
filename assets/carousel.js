/* The carousel workspace: the cards, the style selector, the thumbnail rail
   and the toolbar slot. The card itself is not in here -- the page's engine
   renders it exactly as it always has, and this file only decides which
   card's state is in the engine at any moment.

   One engine, many cards. The card binds element ids, so a page can hold
   exactly one live instance of it; a second card is not a second renderer
   but a second state object. Selecting a card snapshots the outgoing one
   and restores the incoming one, which is why every card keeps its own
   content, colours, images and logo without any of them being able to
   touch each other. The visible consequence: the centre canvas is the only
   live card, and a thumbnail is the last frame its card rendered.

   This began as the Carousel Builder's own file and was made shared rather
   than copied when Cooking Club needed the same workspace. Everything that
   was specific to one card engine is now an option: the styles, the state
   signature, the blank template, the thumbnail's backdrop and the element
   ids. Behaviour is unchanged for a caller that passes the old values,
   which is what the Builder's suites check.

   Two controls are OPT-IN: duplicate and reorder. The Builder shipped
   without them and must not change, so they render only where a workspace
   asks for them.

     window.Carousel.create({
       engine, styles, signature, emptyDoc, onRendered,
       thumbBg, ids, features: { duplicate, reorder },
     })  ->  the workspace's API, which the page assigns where its suite
             expects it (window.__carousel).
*/
window.Carousel = (() => {
  'use strict';

  function create(opts) {

    const card = opts.engine;
    if (!card) return null;

    // The styles this workspace offers, and what each is waiting for if it is
    // not ready. The list belongs to the page, not to the rail.
    const STYLES = opts.styles;
    const FIRST = STYLES[0].key;
    // Duplicate and reorder are OFF unless a workspace asks for them. The
    // Carousel Builder does not, so its rail is exactly what it always was;
    // Cooking Club does. One component, two configurations -- rather than two
    // rails to keep in step.
    const FEAT = { duplicate: false, reorder: false, ...(opts.features || {}) };
    const ids = { styleBar: 'styleBar', rail: 'cardRail', addBtn: 'addCard',
                  undoRow: 'railUndo', toolsTitle: 'toolsTitle', stubNote: 'stubNote',
                  canvas: 'canvas', builder: '.builder', shared: '#panelShared',
                  ...(opts.ids || {}) };
    const THUMB_BG = opts.thumbBg || '#c9edfa';

    const styleBar = document.getElementById(ids.styleBar);
    const rail = document.getElementById(ids.rail);
    const addBtn = document.getElementById(ids.addBtn);
    const undoRow = document.getElementById(ids.undoRow);
    const toolsTitle = document.getElementById(ids.toolsTitle);
    const panels = [...document.querySelectorAll('.tool-panel')];
    const stubNote = document.getElementById(ids.stubNote);

    const THUMB_W = 116;
    const THUMB_H = Math.round(THUMB_W * 1500 / 1200);

    // A card is its style and its state. The state is whatever the engine
    // says a card is -- this file never reaches inside it, so a field added
    // to the card later rides along without a change here.
    let cards = [];          // COMMITTED cards only
    let current = 0;
    let nextId = 1;

    // The provisional card. A style button is a preview, not an addition: the
    // card it shows is live in the engine and visible in the rail, but it is
    // not in the carousel until it is committed -- by its floating plus, or by
    // the first edit made to it.
    //
    // `temp` is non-null exactly when `current` is -1, which is the state the
    // workspace already had for the blank template. Every path that reaches for
    // cards[current] already guards on it, which is why this fits here instead
    // of being bolted on.
    let temp = null;         // { style, thumb, sig } while one is live

    // What makes a document itself, flattened. Committing on "the user started
    // working" is ONE comparison against this rather than a list of listeners:
    // the state the engine hands back is the same one the workspace already
    // stores, so typing, an upload, a bubble, a colour, the logo, a gradient
    // slider, alignment, placement, a show toggle and the proofreader's Accept
    // all move it -- including controls a hand-written list would miss, and
    // anything added to the card later. A render that is not an edit -- a font
    // landing, a resize, a selection -- leaves it identical.
    const signature = opts.signature;

    function newCard(style) {
      return { id: nextId++, style: style || FIRST, state: null, thumb: null };
    }

    /* ---------- the style selector ---------- */

    function buildStyleBar() {
      styleBar.textContent = '';
      STYLES.forEach((st) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'style-btn';
        b.dataset.style = st.key;
        b.textContent = st.name;
        b.disabled = !st.ready;
        b.title = st.ready
          ? `${st.name} card`
          : `${st.name} cards arrive in ${st.phase}`;
        b.setAttribute('aria-pressed', 'false');
        if (st.ready) b.addEventListener('click', () => setStyle(st.key));
        styleBar.appendChild(b);
      });
    }

    // The selector reflects the selected card, so moving between cards shows
    // what each one is rather than what was last clicked.
    function syncStyleBar() {
      const key = temp ? temp.style : (cards[current] ? cards[current].style : FIRST);
      const shell = document.querySelector(ids.builder);
      if (shell) shell.classList.toggle('is-empty', isEmpty());
      [...styleBar.children].forEach((b) => {
        const on = b.dataset.style === key;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      const st = STYLES.find((x) => x.key === key) || STYLES[0];
      toolsTitle.textContent = `${st.name} controls`;
      // Two panels are on screen for a working style: the shared controls --
      // image, logo, gradient, colour, alignment, which belong to the card
      // rather than to its style -- and that style's own. A style with no
      // layout yet shows the stub instead of both.
      panels.forEach((p) => {
        const k = p.dataset.style;
        p.hidden = st.ready ? (k !== st.key && k !== 'shared') : k !== 'stub';
      });
      // A shared control can still belong to only some styles -- a text card
      // has no photo, no scrim and no placement -- so each group may name the
      // styles it appears on. No attribute means every style.
      document.querySelectorAll(`${ids.shared} .control-group[data-styles]`).forEach((g) => {
        g.hidden = !g.dataset.styles.split(' ').includes(key);
      });
      if (!st.ready) {
        stubNote.textContent = `${st.name} cards and their controls arrive in ${st.phase}. `
          + 'The workspace is built around all five styles, so nothing here moves when they land.';
      }
    }

    // A style button starts a PROVISIONAL card, and never converts or touches
    // a committed one: a quote card and a headline card do not hold the same
    // copy, so changing a card's style in place would either throw work away or
    // leave fields behind that the new layout cannot show.
    //
    // Clicking the style a provisional card already is does nothing, so no
    // amount of clicking can pile up cards; clicking a different one replaces
    // it where it stands. With a committed card selected it begins a new
    // provisional card -- including when the style is the one that card already
    // is, because the button means "start a card of this style".
    function setStyle(key) {
      const st = STYLES.find((x) => x.key === key);
      if (!st || !st.ready) return;
      if (temp) {
        if (temp.style === key) return;
        startTemp(key);
        return;
      }
      if (cards[current]) {
        captureThumb();
        cards[current].state = card.getState();
      }
      startTemp(key);
    }

    // Loads a fresh document of that style into the engine and makes it the
    // live card without putting it in the carousel. `doc` is only passed when
    // the caller has one already -- the blank left behind by deleting the last
    // card -- so that the canvas is not re-rendered for nothing.
    function startTemp(style, doc) {
      pendingId = null;
      temp = { style: style || FIRST, thumb: null, sig: '' };
      current = -1;
      if (doc !== false) card.setState(doc || blank(temp.style));
      temp.sig = signature(card.getState());
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    // The provisional card becomes a real one. Both routes end here: the plus
    // on its thumbnail, and the first edit. Committing is one-way -- typing a
    // character and deleting it again does not hand the card back.
    function commitTemp() {
      if (!temp) return;
      const c = newCard(temp.style);
      c.state = card.getState();
      c.thumb = temp.thumb;          // the frame already drawn for the rail
      temp = null;
      pendingId = null;
      undoCard = null;
      cards.push(c);
      current = cards.length - 1;
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    /* ---------- the rail ---------- */

    // A rail item is a slot holding two controls: the thumbnail, which
    // selects, and the trash, which deletes. They are siblings rather than
    // nested because a button cannot live inside a button -- and because the
    // trash must never select the card it is deleting.
    function renderRail() {
      rail.textContent = '';
      if (isEmpty()) {
        const p = document.createElement('p');
        p.className = 'rail-empty';
        p.textContent = 'No cards yet';
        rail.appendChild(p);
      }
      cards.forEach((c, i) => {
        const slot = document.createElement('div');
        slot.className = 'card-slot' + (pendingId === c.id ? ' is-confirming' : '');
        slot.dataset.card = String(c.id);

        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'card-thumb' + (i === current ? ' active' : '');
        b.dataset.card = String(c.id);
        b.title = `Card ${i + 1}`;
        b.setAttribute('aria-pressed', String(i === current));
        const cv = document.createElement('canvas');
        cv.width = THUMB_W; cv.height = THUMB_H;
        const g = cv.getContext('2d');
        g.fillStyle = THUMB_BG;
        g.fillRect(0, 0, THUMB_W, THUMB_H);
        if (c.thumb) g.drawImage(c.thumb, 0, 0, THUMB_W, THUMB_H);
        b.appendChild(cv);
        const no = document.createElement('span');
        no.className = 'card-thumb-no';
        no.textContent = String(i + 1);
        b.appendChild(no);
        b.addEventListener('click', () => select(i));
        slot.appendChild(b);

        // The trash carries the card's id, not its position: the list shifts
        // under these buttons every time one is used, and an index would then
        // delete whichever card had moved into that slot.
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'card-del';
        del.dataset.del = String(c.id);
        del.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
          + '<path d="M6.5 2.5h3M3 4.5h10M4.75 4.5l.5 8.25h5.5l.5-8.25M6.9 6.6v4.1M9.1 6.6v4.1"'
          + ' fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
        del.title = `Delete card ${i + 1}`;
        del.setAttribute('aria-label', del.title);
        del.addEventListener('click', (e) => { e.stopPropagation(); askDelete(c.id); });
        slot.appendChild(del);

        if (FEAT.duplicate || FEAT.reorder) slot.appendChild(opsBar(c, i));

        if (pendingId === c.id) slot.appendChild(confirmBar(c.id, i));
        rail.appendChild(slot);
      });
      if (temp) rail.appendChild(tempSlot());
      renderUndo();
    }

    // The provisional card's slot: the live frame, a dashed outline and the
    // plus that keeps it. No number, because it has no place in the carousel
    // yet, and no trash, because choosing another style replaces it and
    // selecting a committed card drops it.
    function tempSlot() {
      const slot = document.createElement('div');
      slot.className = 'card-slot is-temp';

      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'card-thumb active';
      b.title = 'Not in the carousel yet \u2014 keep it with the plus, or just start editing';
      b.setAttribute('aria-pressed', 'true');
      const cv = document.createElement('canvas');
      cv.width = THUMB_W; cv.height = THUMB_H;
      const g = cv.getContext('2d');
      g.fillStyle = THUMB_BG;
      g.fillRect(0, 0, THUMB_W, THUMB_H);
      if (temp.thumb) g.drawImage(temp.thumb, 0, 0, THUMB_W, THUMB_H);
      b.appendChild(cv);
      slot.appendChild(b);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'card-plus';
      plus.id = 'keepCard';
      plus.title = 'Keep this card';
      plus.setAttribute('aria-label', 'Keep this card in the carousel');
      plus.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
        + '<path d="M8 3.6v8.8M3.6 8h8.8" fill="none" stroke="currentColor"'
        + ' stroke-width="1.6" stroke-linecap="round"/></svg>';
      plus.addEventListener('click', (e) => { e.stopPropagation(); commitTemp(); });
      slot.appendChild(plus);
      return slot;
    }

    // Deleting is permanent, so it asks first -- in the rail rather than in a
    // native confirm(), which blocks the page, cannot be styled and would sit
    // outside the document a test can drive.
    function confirmBar(id, i) {
      const bar = document.createElement('div');
      bar.className = 'card-confirm';
      const label = document.createElement('span');
      label.textContent = `Delete ${i + 1}?`;
      bar.appendChild(label);
      const yes = document.createElement('button');
      yes.type = 'button';
      yes.className = 'card-confirm-yes';
      yes.dataset.confirm = String(id);
      yes.textContent = 'Delete';
      yes.addEventListener('click', (e) => { e.stopPropagation(); doDelete(id); });
      bar.appendChild(yes);
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'card-confirm-no';
      no.dataset.cancel = String(id);
      no.setAttribute('aria-label', 'Keep this card');
      no.textContent = '\u00d7';
      no.addEventListener('click', (e) => { e.stopPropagation(); cancelDelete(); });
      bar.appendChild(no);
      return bar;
    }

    /* ---------- delete, and taking it back ---------- */

    let pendingId = null;      // the card whose trash has been clicked once
    let undoCard = null;       // the card that was deleted, and where it was

    function askDelete(id) {
      pendingId = id;
      renderRail();
    }

    function cancelDelete() {
      if (pendingId === null) return;
      pendingId = null;
      renderRail();
    }

    function doDelete(id) {
      const i = cards.findIndex((c) => c.id === id);
      if (i < 0) return;
      pendingId = null;

      const wasSelected = i === current;
      // The selected card's truth is in the engine, not in its last snapshot,
      // so take one before it goes -- otherwise undo would bring back the card
      // as it was at the last snapshot and silently drop everything typed
      // since. For any other card the snapshot is already current, and the
      // engine belongs to the selection instead.
      if (wasSelected) cards[i].state = card.getState();
      else if (cards[current]) cards[current].state = card.getState();
      undoCard = { index: i, card: cards[i] };
      cards.splice(i, 1);

      if (!cards.length) {
        // The last card went. The workspace does not close or complain: it
        // falls back to the blank template, which is now a provisional card --
        // in the rail with its plus, ready for a style to be chosen or a
        // headline to be typed. The deletion is still undoable.
        const keep = undoCard;
        startTemp(FIRST, emptyDoc());
        undoCard = keep;
      } else if (wasSelected) {
        // The next card takes the deleted one's place -- the one that slid
        // into this index, or the last card when the end was deleted.
        current = Math.min(i, cards.length - 1);
        card.setState(cards[current].state || blank(cards[current].style));
        cards[current].state = card.getState();
      } else if (current > i) {
        // The selection did not change card, only index. The engine is left
        // alone: it holds edits newer than this card's last snapshot, and
        // reloading would throw them away.
        current -= 1;
      }
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    // Undo puts the card back where it was and selects it, so what came back
    // is visible rather than merely counted.
    function undo() {
      if (!undoCard) return;
      const { index, card: back } = undoCard;
      undoCard = null;
      temp = null;
      // There may be no current card at all: undoing the deletion of the last
      // one starts from the blank template, which belongs to nobody and has
      // nothing to snapshot.
      if (cards[current]) {
        cards[current].state = card.getState();
        captureThumb();
      }
      cards.splice(Math.min(index, cards.length), 0, back);
      current = Math.min(index, cards.length - 1);
      card.setState(cards[current].state || blank(cards[current].style));
      cards[current].state = card.getState();
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    // Offered until the next card operation rather than for a number of
    // seconds: a timer would make whether you can undo depend on how fast you
    // read, and would make the test depend on the clock.
    function renderUndo() {
      undoRow.textContent = '';
      if (!undoCard) { undoRow.hidden = true; return; }
      undoRow.hidden = false;
      const label = document.createElement('span');
      label.textContent = `Card ${undoCard.index + 1} deleted`;
      undoRow.appendChild(label);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rail-undo-btn';
      b.id = 'undoDelete';
      b.textContent = 'Undo';
      b.addEventListener('click', undo);
      undoRow.appendChild(b);
    }

    // The live card's thumbnail, taken from the canvas the engine just drew.
    // Debounced, because render() runs on every keystroke and a thumbnail does
    // not need to.
    let thumbTimer = null;
    function scheduleThumb() {
      if (thumbTimer) return;
      thumbTimer = setTimeout(() => {
        thumbTimer = null;
        maybeCommit();
        captureThumb();
      }, 180);
    }

    // "The user started working on it." One comparison, on the hook the card
    // already calls when it has repainted, so every edit route arrives here.
    function maybeCommit() {
      if (!temp || signature(card.getState()) === temp.sig) return;
      commitTemp();
    }

    function captureThumb() {
      const src = document.getElementById(ids.canvas);
      // The engine paints as soon as it loads, which is before this file has
      // anything to attach a thumbnail to. The provisional card gets one the
      // same way a committed card does -- it is the live card, after all.
      const c = temp || cards[current];
      if (!src || !src.width || !c) return;
      if (!c.thumb) {
        c.thumb = document.createElement('canvas');
        c.thumb.width = THUMB_W; c.thumb.height = THUMB_H;
      }
      const g = c.thumb.getContext('2d');
      g.clearRect(0, 0, THUMB_W, THUMB_H);
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, THUMB_W, THUMB_H);
      const live = temp ? rail.querySelector('.card-slot.is-temp') : rail.children[current];
      if (live) {
        const lg = live.querySelector('canvas').getContext('2d');
        lg.clearRect(0, 0, THUMB_W, THUMB_H);
        lg.drawImage(c.thumb, 0, 0);
      }
    }

    opts.onRendered(scheduleThumb);

    /* ---------- selection ---------- */

    function select(i) {
      if (!cards[i] || (i === current && !temp)) return;
      // A provisional card is a preview: nothing was committed and nothing was
      // typed into it, or it would have committed itself. Choosing another card
      // simply drops it.
      temp = null;
      if (!cards[current]) {            // coming from the provisional card
        current = i;
        card.setState(cards[current].state || blank(cards[current].style));
        renderRail();
        syncStyleBar();
        captureThumb();
        return;
      }
      // Snapshot before anything else: the outgoing card's state has to be
      // taken from the engine while it is still the engine's state.
      captureThumb();
      cards[current].state = card.getState();
      current = i;
      card.setState(cards[current].state || blank(cards[current].style));
      cards[current].state = card.getState();
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    // A new card starts from the document the ENGINE starts from, not from a
    // copy of the one being edited: adding a card must not inherit someone
    // else's photo or headline. The engine owns that template -- it is the one
    // place that knows every field a card has, so a field added to the card
    // joins this automatically instead of having to be listed again here.
    function blank(style) {
      return card.blankDoc(style || FIRST);
    }

    // The blank template: the same reset as a new card, with every text field
    // cleared so the placeholders show through. One function, so no field can
    // be remembered in one path and forgotten in another -- "no text, images,
    // logo settings or formatting from the deleted card" is a single statement
    // here rather than a list to keep in step.
    const emptyDoc = () => opts.emptyDoc(blank(FIRST));

    const isEmpty = () => cards.length === 0;

    function addCard(style) {
      // The rail's own button, with a provisional card live, means "keep this
      // one": adding a second blank beside it is not what was asked for.
      if (temp && typeof style !== 'string') { commitTemp(); return; }
      temp = null;
      pendingId = null;
      undoCard = null;
      if (cards[current]) {
        cards[current].state = card.getState();
        captureThumb();
      }
      cards.push(newCard(typeof style === 'string' ? style : undefined));
      current = cards.length - 1;
      card.setState(blank(cards[current].style));
      cards[current].state = card.getState();
      renderRail();
      syncStyleBar();
      captureThumb();
    }


    // Duplicate and reorder, for the workspaces that ask for them. They sit at
    // the foot of the slot rather than beside the trash, which keeps the
    // Carousel Builder's rail -- which has neither -- pixel for pixel what it
    // was. Each carries the card's ID for the same reason the trash does: the
    // list shifts under these buttons every time one is used.
    function opsBar(c, i) {
      const bar = document.createElement('div');
      bar.className = 'card-ops';
      const btn = (cls, glyph, label, fn, off) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `card-op ${cls}`;
        b.innerHTML = glyph;
        b.title = label;
        b.setAttribute('aria-label', label);
        b.disabled = !!off;
        b.dataset.card = String(c.id);
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        return b;
      };
      if (FEAT.reorder) {
        bar.appendChild(btn('card-up', '&#8593;', `Move card ${i + 1} up`,
                            () => moveCard(c.id, -1), i === 0));
        bar.appendChild(btn('card-down', '&#8595;', `Move card ${i + 1} down`,
                            () => moveCard(c.id, 1), i === cards.length - 1));
      }
      if (FEAT.duplicate) {
        bar.appendChild(btn('card-dup',
          '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
          + '<rect x="5.2" y="2.6" width="8.2" height="8.2" rx="1.4" fill="none"'
          + ' stroke="currentColor" stroke-width="1.3"/>'
          + '<path d="M10.8 13.4H4.1a1.5 1.5 0 0 1-1.5-1.5V5.2" fill="none"'
          + ' stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
          `Duplicate card ${i + 1}`, () => duplicateCard(c.id)));
      }
      return bar;
    }

    // A copy is INDEPENDENT of its original in everything but the decoded
    // image. Plain objects and arrays are cloned, so panning one card's photo
    // or editing its rows cannot reach the other; an Image or a canvas is
    // shared by reference, because re-decoding a photograph to duplicate a
    // card would cost a second decode for pixels that are identical.
    function cloneState(v) {
      if (Array.isArray(v)) return v.map(cloneState);
      if (v && typeof v === 'object') {
        if (v instanceof HTMLElement || v instanceof HTMLImageElement
            || v instanceof HTMLCanvasElement || v instanceof Image) return v;
        const out = {};
        for (const k of Object.keys(v)) out[k] = cloneState(v[k]);
        return out;
      }
      return v;
    }

    function duplicateCard(id) {
      const i = cards.findIndex((c) => c.id === id);
      if (i < 0) return;
      temp = null;
      pendingId = null;
      undoCard = null;
      // The selected card's truth is in the engine, not in its last snapshot.
      if (cards[current]) {
        cards[current].state = card.getState();
        captureThumb();
      }
      const src = cards[i];
      const copy = newCard(src.style);
      copy.state = (opts.cloneState || cloneState)(src.state || blank(src.style));
      if (src.thumb) {
        copy.thumb = document.createElement('canvas');
        copy.thumb.width = THUMB_W;
        copy.thumb.height = THUMB_H;
        copy.thumb.getContext('2d').drawImage(src.thumb, 0, 0);
      }
      cards.splice(i + 1, 0, copy);
      current = i + 1;
      card.setState(copy.state);
      cards[current].state = card.getState();
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    // Reordering moves a card in the list and nothing else: the selection
    // follows the card it was on, and the engine is never reloaded, so edits
    // newer than the last snapshot survive being dragged up the rail.
    function moveCard(id, dir) {
      const i = cards.findIndex((c) => c.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= cards.length) return;
      pendingId = null;
      if (cards[current]) cards[current].state = card.getState();
      const [c] = cards.splice(i, 1);
      cards.splice(j, 0, c);
      if (current === i) current = j;
      else if (current === j) current = i;
      renderRail();
      syncStyleBar();
      captureThumb();
    }

    /* ---------- start ---------- */

    function start() {
      cards = [];
      buildStyleBar();
      // The workspace opens on a provisional card, for the same reason a style
      // button makes one: it is blank and nobody has worked on it. Starting
      // with a committed card would put something in the carousel that was
      // never asked for, which is the whole complaint. The live document is
      // adopted as it stands rather than re-set, so the card the engine has
      // already painted is untouched.
      startTemp(FIRST, false);
      addBtn.addEventListener('click', addCard);

      // A confirmation that cannot be walked away from is a trap: Escape and
      // a click anywhere outside the rail both take it back.
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pendingId !== null) { e.preventDefault(); cancelDelete(); }
      });
      document.addEventListener('pointerdown', (e) => {
        if (pendingId === null) return;
        if (e.target.closest && e.target.closest('.card-slot')) return;
        cancelDelete();
      });
    }

    // The first render needs the fonts; until then the canvas is empty and a
    // thumbnail of it would be blank. The engine repaints when they land.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(start);
    else start();

    // What the suite drives. Deliberately the workspace's own surface, kept
    // apart from window.__card so the card's API stays what it was.
    return {
      STYLES: STYLES.map((s) => ({ ...s })),
      cards: () => cards.map((c, i) => ({ id: c.id, style: c.style, selected: i === current,
                                          hasState: !!c.state, hasThumb: !!c.thumb })),
      count: () => cards.length,
      current: () => current,
      select,
      addCard,
      setStyle,
      askDelete,
      cancelDelete,
      deleteCard: doDelete,
      undo,
      pendingDelete: () => pendingId,
      isEmpty,
      emptyDoc,
      isTemp: () => !!temp,
      tempStyle: () => (temp ? temp.style : null),
      commitTemp,
      styleOf: (i) => (cards[i] ? cards[i].style : null),
      lastDeleted: () => (undoCard ? { index: undoCard.index, id: undoCard.card.id } : null),
      idAt: (i) => (cards[i] ? cards[i].id : null),
      stateOf: (i) => (cards[i] ? cards[i].state : null),
      thumbOf: (i) => (cards[i] && cards[i].thumb ? cards[i].thumb.toDataURL('image/png') : null),
      capture: captureThumb,
      features: () => ({ ...FEAT }),
      duplicateCard,
      moveCard,
    };
  }

  return { create };
})();
