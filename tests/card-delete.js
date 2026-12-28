// Deleting a card from the rail: the confirmation, what actually goes, what
// is selected afterwards, the numbering, and taking it back.
//
// The point of most of these is that deletion is per card rather than "the
// one that happens to be selected", so each check names the card it expects
// to survive and reads it back rather than trusting a count.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('JS: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__carousel && window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(800);

  // Build a carousel whose cards are told apart by their copy, so a deletion
  // can be checked by what survived rather than by how many did.
  const setHead = (t) => page.evaluate(async (text) => {
    const el = document.getElementById('edHeadline');
    el.textContent = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    // Long enough for the workspace's debounced commit to run: typing is
    // what turns the provisional card into a card, and the next step here
    // assumes it already has.
    await new Promise(r => setTimeout(r, 320));
  }, t);
  // The overlay mirrors the canvas's line breaks into the text, so a headline
  // that wraps is stored with a newline where it wrapped. That is the card
  // working as designed; these checks care which cards survived, so they
  // compare on the words rather than on the whitespace.
  const flat = (t) => t.replace(/\s+/g, ' ').trim();
  const heads = () => page.evaluate(() => {
    const n = window.__carousel.count();
    const out = [];
    for (let i = 0; i < n; i++) out.push(window.__carousel.stateOf(i).text.headline.replace(/\s+/g, ' ').trim());
    return out;
  });

  await setHead('ONE');
  for (const t of ['TWO', 'THREE', 'FOUR']) {
    await page.evaluate(() => window.__carousel.addCard());
    await page.waitForTimeout(250);
    await setHead(t);
  }
  await page.evaluate(() => window.__carousel.select(0));
  await page.waitForTimeout(350);
  ok(JSON.stringify(await heads()) === '["ONE","TWO","THREE","FOUR"]',
     `four cards, each with its own copy -> ${(await heads()).join(', ')}`);

  // ---- a control per card, for that card
  const controls = await page.evaluate(() => [...document.querySelectorAll('.card-del')].map((b, i) => ({
    forCard: b.dataset.del, label: b.getAttribute('aria-label'), disabled: b.disabled,
    insideSlot: !!b.closest('.card-slot'),
    sameSlotAsThumb: b.closest('.card-slot').querySelector('.card-thumb').dataset.card === b.dataset.del,
  })));
  ok(controls.length === 4 && controls.every(c => c.insideSlot && c.sameSlotAsThumb),
     'every card has its own delete control, paired with its own thumbnail');
  ok(controls.every((c, i) => c.label === `Delete card ${i + 1}`),
     `each one names the card it would delete -> ${controls.map(c => c.label).join(' | ')}`);
  ok(controls.every(c => !c.disabled), 'with four cards they are all live');

  // ---- clicking the trash does not select, and does not delete
  const before = await heads();
  await page.click('.card-slot:nth-child(3) .card-del');
  await page.waitForTimeout(200);
  const asked = await page.evaluate(() => ({
    pending: window.__carousel.pendingDelete(),
    current: window.__carousel.current(),
    count: window.__carousel.count(),
    bar: !!document.querySelector('.card-slot.is-confirming .card-confirm'),
    barText: (document.querySelector('.card-confirm span') || {}).textContent,
    confirmingCard: (document.querySelector('.card-slot.is-confirming') || {}).dataset?.card,
  }));
  ok(asked.count === 4 && asked.bar && asked.barText === 'Delete 3?',
     `one click asks rather than deletes -> "${asked.barText}", still ${asked.count} cards`);
  ok(asked.current === 0, 'and it does not select the card it is asking about');

  // ---- cancelling leaves everything alone
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const cancelled = await page.evaluate(() => ({
    pending: window.__carousel.pendingDelete(), count: window.__carousel.count(),
    bar: !!document.querySelector('.card-confirm'),
  }));
  ok(cancelled.pending === null && !cancelled.bar && cancelled.count === 4,
     'Escape takes the question back and the card stays');
  ok(JSON.stringify(await heads()) === JSON.stringify(before), 'nothing else moved either');

  // ---- deleting an unselected card: only that card goes, and the live
  // card is not reloaded under the selection
  await page.evaluate(() => window.__carousel.select(0));
  await page.waitForTimeout(300);
  await setHead('ONE EDITED SINCE ITS LAST SNAPSHOT');
  const livePixels = () => page.evaluate(async () => {
    const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = await crypto.subtle.digest('SHA-256', d);
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  });
  const livedBefore = await livePixels();
  await page.click('.card-slot:nth-child(3) .card-del');
  await page.waitForTimeout(150);
  await page.click('.card-confirm-yes');
  await page.waitForTimeout(350);
  const afterThird = await page.evaluate(() => ({
    heads: (() => { const o = []; for (let i = 0; i < window.__carousel.count(); i++) o.push(window.__carousel.stateOf(i).text.headline.replace(/\s+/g, ' ').trim()); return o; })(),
    current: window.__carousel.current(),
    numbers: [...document.querySelectorAll('.card-thumb-no')].map(n => n.textContent).join(','),
  }));
  ok(JSON.stringify(afterThird.heads) === '["ONE EDITED SINCE ITS LAST SNAPSHOT","TWO","FOUR"]',
     `only card 3 went -> ${afterThird.heads.join(', ')}`);
  ok(afterThird.numbers === '1,2,3', `the rail renumbers itself -> ${afterThird.numbers}`);
  ok(afterThird.current === 0, 'the selection stays on the card it was on');
  ok(await livePixels() === livedBefore,
     'and the live card is untouched: deleting another card does not reload the engine');

  // ---- deleting the selected card selects the next one and loads it
  await page.evaluate(() => window.__carousel.select(1));
  await page.waitForTimeout(350);
  await page.click('.card-slot:nth-child(2) .card-del');
  await page.waitForTimeout(150);
  await page.click('.card-confirm-yes');
  await page.waitForTimeout(400);
  const afterSelected = await page.evaluate(() => ({
    heads: (() => { const o = []; for (let i = 0; i < window.__carousel.count(); i++) o.push(window.__carousel.stateOf(i).text.headline.replace(/\s+/g, ' ').trim()); return o; })(),
    current: window.__carousel.current(),
    live: document.getElementById('edHeadline').textContent.replace(/\s+/g, ' ').trim(),
  }));
  ok(JSON.stringify(afterSelected.heads) === '["ONE EDITED SINCE ITS LAST SNAPSHOT","FOUR"]'
     && afterSelected.current === 1 && afterSelected.live === 'FOUR',
     `deleting the selected card hands the slot to the next one and loads it -> card ${afterSelected.current + 1}, "${afterSelected.live}"`);

  // ---- undo puts it back where it was, and shows it
  const undoRow = await page.evaluate(() => ({
    shown: !document.getElementById('railUndo').hidden,
    text: document.getElementById('railUndo').textContent,
    last: window.__carousel.lastDeleted(),
  }));
  ok(undoRow.shown && /deleted/i.test(undoRow.text) && undoRow.last && undoRow.last.index === 1,
     `the undo line offers the card that just went -> "${undoRow.text.trim()}"`);
  await page.click('#undoDelete');
  await page.waitForTimeout(450);
  const undone = await page.evaluate(() => ({
    heads: (() => { const o = []; for (let i = 0; i < window.__carousel.count(); i++) o.push(window.__carousel.stateOf(i).text.headline.replace(/\s+/g, ' ').trim()); return o; })(),
    current: window.__carousel.current(),
    live: document.getElementById('edHeadline').textContent.replace(/\s+/g, ' ').trim(),
    numbers: [...document.querySelectorAll('.card-thumb-no')].map(n => n.textContent).join(','),
    rowGone: document.getElementById('railUndo').hidden,
  }));
  ok(JSON.stringify(undone.heads) === '["ONE EDITED SINCE ITS LAST SNAPSHOT","TWO","FOUR"]',
     `undo restores the card at its own position -> ${undone.heads.join(', ')}`);
  ok(undone.current === 1 && undone.live === 'TWO', 'and selects it, so what came back is visible');
  ok(undone.numbers === '1,2,3' && undone.rowGone, 'the numbering follows and the undo line stands down');

  // ---- the last card can go too, and lands on a blank template
  // Give the lone survivor everything a card can carry, so "retains nothing
  // from the deleted card" is checked against a card that had plenty.
  await page.evaluate(async () => {
    while (window.__carousel.count() > 1) {
      window.__carousel.deleteCard(window.__carousel.idAt(window.__carousel.count() - 1));
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    window.__card.setInk('#363b43');
    window.__card.setEyebrowInk('#cc0e00');
    window.__card.setLogo('black');
    window.__card.setAlign('left', 'top');
    window.__card.setTypeset(false);
    const c = document.createElement('canvas'); c.width = c.height = 600;
    const g = c.getContext('2d'); g.fillStyle = '#204060'; g.fillRect(0, 0, 600, 600);
    await window.__card.addBubble(0, c.toDataURL('image/png'));
    await new Promise(r => setTimeout(r, 250));
  });
  await setHead('THE LAST ONE');
  await page.waitForTimeout(250);

  const lone = await page.evaluate(() => {
    const b = document.querySelector('.card-del');
    return { count: window.__carousel.count(), disabled: b.disabled, title: b.title };
  });
  ok(lone.count === 1 && !lone.disabled && lone.title === 'Delete card 1',
     `the only card's trash is live, not refused -> "${lone.title}"`);

  await page.click('.card-slot:nth-child(1) .card-del');
  await page.waitForTimeout(150);
  await page.click('.card-confirm-yes');
  await page.waitForTimeout(450);

  const empty = await page.evaluate(() => ({
    count: window.__carousel.count(),
    isEmpty: window.__carousel.isEmpty(),
    current: window.__carousel.current(),
    railLine: (document.querySelector('.rail-empty') || {}).textContent,
    addCard: !!document.getElementById('addCard'),
    styles: [...document.querySelectorAll('.style-btn')].map(b => b.dataset.style).join(','),
    headlineLive: !document.querySelector('.style-btn[data-style="headline"]').disabled,
    text: {
      eyebrow: document.getElementById('edEyebrow').textContent,
      headline: document.getElementById('edHeadline').textContent,
      dek: document.getElementById('edDek').textContent,
    },
    // THE DRAWN COLOUR AND MARK, not the stored ones, AND BOTH STORED KEYS
    // beside them. A blank card is AUTOMATIC on both, so `ink()` and `logo()`
    // are null; what "back to default" means here is the pair the card
    // actually puts on the canvas -- white type and the white lockup, as it
    // always was -- with nothing pinned behind them.
    ink: window.__card.inkResolved(), inkKey: window.__card.ink(),
    eyebrowInk: window.__card.eyebrowInk(),
    logo: window.__card.logoResolved(), logoKey: window.__card.logo(),
    align: { ...window.__card.align },
    typeset: window.__card.typeset(),
    bubbles: window.__card.bubbles().filter(Boolean).length,
    photo: !!window.__card.bgPan(),
  }));
  ok(empty.count === 0 && empty.isEmpty && empty.current === -1,
     `deleting the only card empties the carousel rather than refusing -> ${empty.count} cards`);
  ok(/no cards/i.test(empty.railLine || '') && empty.addCard,
     `the rail says so and still offers Add card -> "${empty.railLine}"`);
  ok(empty.styles === 'headline,quote,text,meme' && empty.headlineLive,
     'the style selector is intact, with Headline still selectable');
  ok(!empty.text.eyebrow && !empty.text.headline && !empty.text.dek,
     'the blank template carries no text at all, sample copy included');
  ok(empty.ink === '#ffffff' && empty.inkKey === null
     && empty.eyebrowInk === null && empty.logo === 'white'
     && empty.logoKey === null
     && empty.align.h === 'center' && empty.align.v === 'original' && empty.typeset === true
     && empty.bubbles === 0 && !empty.photo,
     'and nothing of the deleted card: colours, logo, placement, typeset, bubble and photo are all back to default');

  // the blank frame is the template's own, not the deleted card's
  const blankPixels = await page.evaluate(async () => {
    const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = await crypto.subtle.digest('SHA-256', d);
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  });
  const freshBlank = await page.evaluate(async () => {
    const before = window.__card.getState();
    window.__card.setState(window.__carousel.emptyDoc());
    await new Promise(r => setTimeout(r, 200));
    const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = await crypto.subtle.digest('SHA-256', d);
    const h = Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
    window.__card.setState(before);
    await new Promise(r => setTimeout(r, 150));
    return h;
  });
  ok(blankPixels === freshBlank,
     `the canvas is a freshly loaded blank template, pixel for pixel -> ${blankPixels}`);

  // ---- undo brings the last card back
  await page.click('#undoDelete');
  await page.waitForTimeout(450);
  const restored = await page.evaluate(() => ({
    count: window.__carousel.count(),
    head: window.__carousel.stateOf(0).text.headline.replace(/\s+/g, ' ').trim(),
    ink: window.__card.ink(), logo: window.__card.logo(),
    bubbles: window.__card.bubbles().filter(Boolean).length,
    numbers: [...document.querySelectorAll('.card-thumb-no')].map(n => n.textContent).join(','),
  }));
  ok(restored.count === 1 && restored.head === 'THE LAST ONE' && restored.ink === '#363b43'
     && restored.logo === 'black' && restored.bubbles === 1 && restored.numbers === '1',
     `undo brings the last card back whole -> "${restored.head}", charcoal, black lockup, 1 bubble`);

  // ---- typing on the blank template starts a card
  await page.evaluate(() => window.__carousel.deleteCard(window.__carousel.idAt(0)));
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.__carousel.isEmpty()), 'empty again, to type into');
  await page.click('#edHeadline');
  await page.keyboard.type('Typed straight onto the blank');
  await page.waitForTimeout(400);
  // The selected card's truth is the engine, not its last snapshot -- the
  // snapshot refreshes on the next card operation, which is checked below.
  const adopted = await page.evaluate(() => ({
    count: window.__carousel.count(),
    current: window.__carousel.current(),
    head: document.getElementById('edHeadline').textContent.replace(/\s+/g, ' ').trim(),
    numbers: [...document.querySelectorAll('.card-thumb-no')].map(n => n.textContent).join(','),
    railLine: !!document.querySelector('.rail-empty'),
  }));
  ok(adopted.count === 1 && adopted.current === 0 && adopted.head === 'Typed straight onto the blank',
     `typing on the blank template makes it Card 1 and keeps what was typed -> "${adopted.head}"`);
  ok(adopted.numbers === '1' && !adopted.railLine, 'and the rail picks it up as card 1');
  // and the typing is really in the card, not only on screen: add a second
  // card, which snapshots the first, and read it back
  await page.evaluate(() => window.__carousel.addCard());
  await page.waitForTimeout(350);
  const kept = await page.evaluate(() =>
    window.__carousel.stateOf(0).text.headline.replace(/\s+/g, ' ').trim());
  ok(kept === 'Typed straight onto the blank',
     `and it is stored in the card, not just on screen -> "${kept}"`);
  await page.evaluate(() => window.__carousel.deleteCard(window.__carousel.idAt(1)));
  await page.waitForTimeout(300);

  // ---- from empty, a style is a provisional card until it is kept
  await page.evaluate(() => window.__carousel.deleteCard(window.__carousel.idAt(0)));
  await page.waitForTimeout(400);
  const emptyTemp = await page.evaluate(() => ({
    count: window.__carousel.count(), temp: window.__carousel.isTemp(),
    style: window.__carousel.tempStyle(),
  }));
  ok(emptyTemp.count === 0 && emptyTemp.temp && emptyTemp.style === 'headline',
     'the blank left by the last deletion is itself a provisional card');
  await page.click('.style-btn[data-style="quote"]');
  await page.waitForTimeout(450);
  const switched = await page.evaluate(() => ({
    count: window.__carousel.count(), style: window.__carousel.tempStyle(),
  }));
  ok(switched.count === 0 && switched.style === 'quote',
     'choosing a style from empty swaps that provisional card rather than adding one');
  await page.click('#keepCard');
  await page.waitForTimeout(450);
  const fromStyle = await page.evaluate(() => ({
    count: window.__carousel.count(),
    style: window.__carousel.cards()[0].style,
    quote: window.__carousel.stateOf(0).text.quote.replace(/\s+/g, ' ').trim(),
  }));
  ok(fromStyle.count === 1 && fromStyle.style === 'quote',
     'and the plus is what puts it in the carousel');
  ok(/Source Sans 3 Black/.test(fromStyle.quote),
     'a card kept this way carries the template copy, as Add card always has');

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
