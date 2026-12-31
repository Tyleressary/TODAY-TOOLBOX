// Provisional cards: the style buttons preview, the plus or the first edit
// commits.
//
// The rule these all circle: a card is in the carousel only once it has been
// kept on purpose. Everything here is driven through the real controls -- the
// style buttons, the floating plus, the toolbar -- rather than through the
// workspace's API, because what is being checked is what a click does.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';

// REVEAL THE TAB THE CONTROL LIVES ON before clicking it. The card panel
// on the three Carousel Builder pages is three tabs now, so a control that
// belongs to the card may not be the one DRAWN -- Playwright waits for a box
// and times out. `__inspector.reveal()` opens the owning tab and is a no-op
// on a page without the inspector, so the same line is right everywhere.
const reveal = async (p, sel) => {
  await p.evaluate((s) => (window.__inspector ? window.__inspector.reveal(s) : null), sel);
  await p.waitForTimeout(120);
};
const URL = `${BASE}/social-templates/social-card/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const page = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  const snap = () => page.evaluate(() => ({
    committed: window.__carousel.count(),
    current: window.__carousel.current(),
    temp: window.__carousel.isTemp(),
    style: window.__carousel.tempStyle(),
    live: window.__card.cardStyle(),
    slots: document.querySelectorAll('.card-slot').length,
    tempSlots: document.querySelectorAll('.card-slot.is-temp').length,
    plus: !!document.getElementById('keepCard'),
    numbers: [...document.querySelectorAll('.card-thumb-no')].map((n) => n.textContent).join(','),
    styleBar: ([...document.querySelectorAll('.style-btn')].find((b) => b.classList.contains('active')) || {}).dataset?.style,
  }));
  const click = async (sel, ms = 450) => { await page.click(sel); await page.waitForTimeout(ms); };
  const style = (k) => click(`.style-btn[data-style="${k}"]`);

  // ---- the workspace opens on one, and it is not in the carousel
  const open = await snap();
  ok(open.committed === 0 && open.temp && open.current === -1,
     `the workspace opens on a provisional card, with nothing in the carousel yet `
     + `-> ${open.committed} cards`);
  ok(open.slots === 1 && open.tempSlots === 1 && open.plus && open.numbers === '',
     'it has a rail slot of its own: dashed, with the plus, and no number');
  ok(open.style === 'headline' && open.styleBar === 'headline',
     'and the style bar shows what it is');

  // ---- switching styles replaces it, and repeating a style does nothing
  await style('quote');
  const q = await snap();
  ok(q.committed === 0 && q.temp && q.style === 'quote' && q.live === 'quote' && q.slots === 1,
     `Quote replaces the provisional card where it stands -> ${q.committed} cards, ${q.slots} slot`);
  await style('quote');
  const again = await snap();
  ok(again.committed === 0 && again.slots === 1,
     'clicking the same style again adds nothing -- repeat clicks cannot pile cards up');
  await style('headline');
  const back = await snap();
  ok(back.committed === 0 && back.slots === 1 && back.live === 'headline',
     'and switching back again still leaves the carousel empty');

  // ---- the plus keeps it
  await click('#keepCard');
  const kept = await snap();
  ok(kept.committed === 1 && kept.current === 0 && !kept.temp,
     `the plus commits it -> ${kept.committed} card`);
  ok(kept.numbers === '1' && !kept.plus && kept.tempSlots === 0,
     'the slot takes its number and the plus goes');

  // ---- a new provisional card leaves the committed one alone
  await style('quote');
  const beside = await snap();
  ok(beside.committed === 1 && beside.temp && beside.slots === 2,
     `starting another provisional card sits it beside the committed one `
     + `-> ${beside.committed} committed, ${beside.slots} slots`);

  // ---- typing commits
  await page.evaluate(async () => {
    const el = document.getElementById('edQuote');
    el.textContent = '“Typing is what keeps it.”';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 500));
  });
  const typed = await snap();
  ok(typed.committed === 2 && !typed.temp && typed.numbers === '1,2',
     'typing into a provisional card commits it, with no plus to press');
  const typedText = await page.evaluate(() =>
    window.__carousel.stateOf(1).text.quote.replace(/\s+/g, ' ').trim());
  ok(typedText === '“Typing is what keeps it.”',
     `and what was typed is in the card, not just on screen -> ${typedText}`);

  // ---- so does any other intentional edit
  // One per provisional card, each through the control a person would use.
  const edits = [
    ['the logo', async () => { await reveal(page, '#logoRow button[data-logo="black"]'); await page.click('#logoRow button[data-logo="black"]'); }],
    ['the text colour', async () => { await reveal(page, '#inkRow button:nth-child(2)'); await page.click('#inkRow button:nth-child(2)'); }],
    ['a gradient slider', async () => {
      await page.evaluate(() => {
        const r = document.getElementById('gradStrength');
        r.value = '0.4';
        r.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }],
    ['placement', async () => { await reveal(page, '#alignY button[data-v="top"]'); await page.click('#alignY button[data-v="top"]'); }],
    ['a bubble', async () => {
      await page.evaluate(async () => {
        const c = document.createElement('canvas');
        c.width = 400; c.height = 400;
        const g = c.getContext('2d');
        g.fillStyle = '#c33'; g.fillRect(0, 0, 400, 400);
        await window.__card.addBubble(0, c.toDataURL('image/png'));
      });
    }],
  ];
  for (const [what, act] of edits) {
    const before = await page.evaluate(() => window.__carousel.count());
    await style(before % 2 ? 'quote' : 'headline');   // a fresh provisional card
    const mid = await page.evaluate(() => window.__carousel.count());
    await act();
    await page.waitForTimeout(500);
    const after = await snap();
    ok(mid === before && after.committed === before + 1 && !after.temp,
       `${what}: provisional while nothing is touched, committed the moment it is`);
  }

  // ---- abandoning one leaves the committed cards exactly as they were
  const beforeAbandon = await page.evaluate(() => ({
    count: window.__carousel.count(),
    texts: Array.from({ length: window.__carousel.count() }, (_, i) =>
      JSON.stringify(window.__carousel.stateOf(i).text)),
  }));
  await style('quote');
  await style('headline');
  await style('quote');
  const afterAbandon = await page.evaluate(() => ({
    count: window.__carousel.count(),
    texts: Array.from({ length: window.__carousel.count() }, (_, i) =>
      JSON.stringify(window.__carousel.stateOf(i).text)),
  }));
  ok(afterAbandon.count === beforeAbandon.count
     && afterAbandon.texts.join('|') === beforeAbandon.texts.join('|'),
     `switching through styles never touches a committed card -> still `
     + `${afterAbandon.count}, all copy intact`);

  // ---- selecting a committed card drops the preview
  await click('.card-slot:nth-child(1) .card-thumb');
  const selected = await snap();
  ok(!selected.temp && selected.current === 0 && selected.tempSlots === 0
     && selected.committed === beforeAbandon.count,
     'clicking a committed thumbnail loads that card and drops the preview');

  // ---- the same style as the selected card still starts a new one
  const selStyle = await page.evaluate(() => window.__carousel.styleOf(0));
  await style(selStyle);
  const sameAgain = await snap();
  ok(sameAgain.temp && sameAgain.style === selStyle
     && sameAgain.committed === beforeAbandon.count,
     `clicking the selected card's own style (${selStyle}) begins a new provisional card `
     + 'rather than doing nothing');

  // ---- Add card, with a provisional card live, keeps that one
  const addBefore = await page.evaluate(() => window.__carousel.count());
  await click('#addCard');
  const added = await snap();
  ok(added.committed === addBefore + 1 && !added.temp,
     `Add card keeps the provisional card rather than adding a second blank `
     + `-> ${added.committed} cards`);

  // ---- delete and undo still behave with a preview on screen
  await style('quote');
  const withTemp = await snap();
  await page.click('.card-slot:nth-child(1) .card-del');
  await page.waitForTimeout(200);
  await page.click('.card-confirm-yes');
  await page.waitForTimeout(500);
  const deleted = await snap();
  ok(deleted.committed === withTemp.committed - 1,
     `deleting a committed card while previewing removes exactly that card `
     + `-> ${deleted.committed} left`);
  await click('#undoDelete');
  const undone = await snap();
  ok(undone.committed === withTemp.committed && !undone.temp,
     'and undo brings it back, selected, with the preview stood down');

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
