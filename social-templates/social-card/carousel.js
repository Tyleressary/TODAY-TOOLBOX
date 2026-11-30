/* The Carousel Builder workspace: the cards, the style selector, the
   thumbnail rail and the toolbar slot. The card itself is not in here --
   app.js renders it exactly as it always has, and this file only decides
   which card's state is in the engine at any moment.

   One engine, many cards. The card binds element ids, so a page can hold
   exactly one live instance of it; a second card is not a second renderer
   but a second state object. Selecting a card snapshots the outgoing one
   and restores the incoming one, which is why every card keeps its own
   content, colours, images and logo without any of them being able to
   touch each other. The visible consequence: the centre canvas is the only
   live card, and a thumbnail is the last frame its card rendered. */
(() => {
  'use strict';

  const card = window.__card;
  if (!card) return;

  // Every style the carousel will have. Only Headline has a layout and a
  // toolbar today; the rest are listed from the start so the workspace is
  // never rearranged to make room for them, and each says what it is
  // waiting for rather than pretending to work.
  const STYLES = [
    { key: 'headline', name: 'Headline', ready: true },
    { key: 'quote', name: 'Quote', ready: false, phase: 'Phase 3' },
    { key: 'text', name: 'Text', ready: false, phase: 'Phase 3' },
    { key: 'listicle', name: 'Listicle', ready: false, phase: 'Phase 3' },
    { key: 'meme', name: 'Meme', ready: false, phase: 'Phase 3' },
  ];

  const styleBar = document.getElementById('styleBar');
  const rail = document.getElementById('cardRail');
  const addBtn = document.getElementById('addCard');
  const undoRow = document.getElementById('railUndo');
  const toolsTitle = document.getElementById('toolsTitle');
  const panels = [...document.querySelectorAll('.tool-panel')];
  const stubNote = document.getElementById('stubNote');

  const THUMB_W = 116;
  const THUMB_H = Math.round(THUMB_W * 1500 / 1200);

  // A card is its style and its state. The state is whatever the engine
  // says a card is -- this file never reaches inside it, so a field added
  // to the card later rides along without a change here.
  let cards = [];
  let current = 0;
  let nextId = 1;

  function newCard() {
    return { id: nextId++, style: 'headline', state: null, thumb: null };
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
    const key = cards[current].style;
    [...styleBar.children].forEach((b) => {
      const on = b.dataset.style === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const st = STYLES.find((x) => x.key === key) || STYLES[0];
    toolsTitle.textContent = `${st.name} controls`;
    panels.forEach((p) => { p.hidden = p.dataset.style !== (st.ready ? st.key : 'stub'); });
    if (!st.ready) {
      stubNote.textContent = `${st.name} cards and their controls arrive in ${st.phase}. `
        + 'The workspace is built around all five styles, so nothing here moves when they land.';
    }
  }

  function setStyle(key) {
    const st = STYLES.find((x) => x.key === key);
    if (!st || !st.ready || cards[current].style === key) return;
    cards[current].style = key;
    syncStyleBar();
    renderRail();
  }

  /* ---------- the rail ---------- */

  // A rail item is a slot holding two controls: the thumbnail, which
  // selects, and the trash, which deletes. They are siblings rather than
  // nested because a button cannot live inside a button -- and because the
  // trash must never select the card it is deleting.
  function renderRail() {
    rail.textContent = '';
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
      g.fillStyle = '#c9edfa';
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
      const only = cards.length <= 1;
      del.disabled = only;
      del.title = only ? 'A carousel keeps at least one card' : `Delete card ${i + 1}`;
      del.setAttribute('aria-label', del.title);
      del.addEventListener('click', (e) => { e.stopPropagation(); askDelete(c.id); });
      slot.appendChild(del);

      if (pendingId === c.id) slot.appendChild(confirmBar(c.id, i));
      rail.appendChild(slot);
    });
    renderUndo();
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
    if (cards.length <= 1) return;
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
    // One card is the floor. Without it the workspace would have nothing to
    // render and the carousel would have to be rebuilt from nothing, which
    // is not something a single click should be able to do.
    if (i < 0 || cards.length <= 1) return;
    pendingId = null;

    const wasSelected = i === current;
    // Only the selected card's state is live in the engine; a card being
    // deleted from under the selection is already a snapshot.
    if (!wasSelected) cards[current].state = card.getState();
    undoCard = { index: i, card: cards[i] };
    cards.splice(i, 1);

    if (wasSelected) {
      // The next card takes the deleted one's place -- the one that slid
      // into this index, or the last card when the end was deleted.
      current = Math.min(i, cards.length - 1);
      card.setState(cards[current].state || blank());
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
    cards[current].state = card.getState();
    captureThumb();
    cards.splice(Math.min(index, cards.length), 0, back);
    current = Math.min(index, cards.length - 1);
    card.setState(cards[current].state || blank());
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
      captureThumb();
    }, 180);
  }

  function captureThumb() {
    const src = document.getElementById('canvas');
    // The engine paints as soon as it loads, which is before this file has
    // any cards to attach a thumbnail to.
    if (!src || !src.width || !cards[current]) return;
    const c = cards[current];
    if (!c.thumb) {
      c.thumb = document.createElement('canvas');
      c.thumb.width = THUMB_W; c.thumb.height = THUMB_H;
    }
    const g = c.thumb.getContext('2d');
    g.clearRect(0, 0, THUMB_W, THUMB_H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, THUMB_W, THUMB_H);
    const live = rail.children[current];
    if (live) {
      const lg = live.querySelector('canvas').getContext('2d');
      lg.clearRect(0, 0, THUMB_W, THUMB_H);
      lg.drawImage(c.thumb, 0, 0);
    }
  }

  window.__cardRendered = scheduleThumb;

  /* ---------- selection ---------- */

  function select(i) {
    if (i === current || !cards[i]) return;
    // Snapshot before anything else: the outgoing card's state has to be
    // taken from the engine while it is still the engine's state.
    captureThumb();
    cards[current].state = card.getState();
    current = i;
    card.setState(cards[current].state || blank());
    cards[current].state = card.getState();
    renderRail();
    syncStyleBar();
    captureThumb();
  }

  // A new card starts from the card the engine starts from, not from a copy
  // of the one being edited: adding a card must not inherit someone else's
  // photo or headline.
  let pristine = null;
  function blank() {
    const p = pristine;
    return {
      text: { ...p.text }, headPristine: p.headPristine, headKey: p.headKey,
      align: { ...p.align }, typeset: p.typeset, ink: p.ink, eyebrowInk: p.eyebrowInk,
      logoKey: p.logoKey, shown: { ...p.shown }, grad: { ...p.grad },
      pickedColour: null, photo: null, bubbles: [null, null], filename: '',
    };
  }

  function addCard() {
    pendingId = null;
    undoCard = null;
    cards[current].state = card.getState();
    captureThumb();
    cards.push(newCard());
    current = cards.length - 1;
    card.setState(blank());
    cards[current].state = card.getState();
    renderRail();
    syncStyleBar();
    captureThumb();
  }

  /* ---------- start ---------- */

  function start() {
    pristine = card.getState();
    cards = [newCard()];
    cards[0].state = card.getState();
    current = 0;
    buildStyleBar();
    renderRail();
    syncStyleBar();
    captureThumb();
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
  window.__carousel = {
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
    lastDeleted: () => (undoCard ? { index: undoCard.index, id: undoCard.card.id } : null),
    idAt: (i) => (cards[i] ? cards[i].id : null),
    stateOf: (i) => (cards[i] ? cards[i].state : null),
    thumbOf: (i) => (cards[i] && cards[i].thumb ? cards[i].thumb.toDataURL('image/png') : null),
    capture: captureThumb,
  };
})();
