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
    await new Promise(r => setTimeout(r, 160));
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

  // ---- the carousel keeps a floor of one card
  await page.evaluate(async () => {
    while (window.__carousel.count() > 1) {
      window.__carousel.deleteCard(window.__carousel.idAt(window.__carousel.count() - 1));
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await page.waitForTimeout(350);
  const floor = await page.evaluate(() => {
    const b = document.querySelector('.card-del');
    return { count: window.__carousel.count(), disabled: b.disabled, title: b.title,
             clicked: (b.click(), window.__carousel.count()) };
  });
  ok(floor.count === 1 && floor.disabled && /at least one card/i.test(floor.title),
     `the last card cannot be deleted -> "${floor.title}"`);
  ok(floor.clicked === 1, 'and clicking it anyway does nothing');

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
