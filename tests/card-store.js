// The series survives the tab.
//
// The claim worth testing is not "something came back" but "the SAME thing
// came back": a reloaded card must hash identically on the canvas and export
// byte-identically, or the memory is quietly changing people's work. The
// photographs are what make that non-trivial -- state carries live decoded
// images, and anything that re-encodes them lossily would show up here.
//
// A reload in the SAME browser context is exactly what closing and reopening
// a tab is, which is why that is how every check below is driven.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;
const FOOD = `${BASE}/social-templates/food/index.html`;

// 4x4 solid PNG. Small, but a real file with real bytes, which is the point:
// the store keeps the file it was given rather than a re-encode of it.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFElEQVR42mP8z8BQz0'
          + 'AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const HASH = async () => {
  const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
  const b = await crypto.subtle.digest('SHA-256', d);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
};

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });

  // Opening the workspace and waiting for the restore to have run, whether it
  // found anything or not.
  async function open(url) {
    await page.goto(url || URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__carousel && window.__carousel.whenReady);
    await page.evaluate(() => window.__carousel.whenReady());
    await page.waitForTimeout(400);
  }
  async function reopen() {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__carousel && window.__carousel.whenReady);
    await page.evaluate(() => window.__carousel.whenReady());
    await page.waitForTimeout(400);
  }
  const save = () => page.evaluate(() => window.__carousel.flush());
  const state = () => page.evaluate(() => ({
    count: window.__carousel.count(),
    current: window.__carousel.current(),
    styles: window.__carousel.cards().map((c) => c.style),
    temp: window.__carousel.isTemp(),
  }));
  const hash = () => page.evaluate(HASH);
  const exported = () => page.evaluate(() => window.__card.exportURL());

  await open();
  ok(await page.evaluate(() => window.__carousel.hasStore()),
     'the workspace has somewhere to keep a series');

  /* ---------- 1. the provisional card is not saved ---------- */

  // The workspace opens on a blank provisional card. Nobody asked for it, so
  // reopening must not find it waiting in the rail -- which is the same rule
  // the carousel already follows for what counts as a card.
  let s = await state();
  ok(s.count === 0 && s.temp, `it opens on a provisional card -> ${s.count} committed`);
  await save();
  await reopen();
  s = await state();
  ok(s.count === 0 && s.temp,
     `and a workspace nobody touched comes back empty -> ${s.count} committed`);

  /* ---------- 2. a real series, reloaded ---------- */

  await page.click('#edHeadline');
  await page.keyboard.type('Kept across a reload');
  await page.waitForTimeout(350);
  await page.setInputFiles('#file-0', {
    name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__carousel.addCard('quote'));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__carousel.addCard('text'));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__carousel.select(0));
  await page.waitForTimeout(400);
  await save();

  const before = { ...(await state()), hash: await hash(), jpg: await exported() };
  ok(before.count === 3, `three cards, a photograph on the first -> ${before.styles.join(', ')}`);

  await reopen();
  const after = { ...(await state()), hash: await hash(), jpg: await exported() };
  ok(after.count === before.count && after.styles.join() === before.styles.join(),
     `the whole series comes back, in order -> ${after.styles.join(', ')}`);
  ok(after.current === before.current,
     `on the card that was selected -> ${after.current}`);
  ok(after.hash === before.hash,
     `and it is the SAME card, pixel for pixel -> ${after.hash}`);
  // The one that would catch a lossy re-encode of the photograph.
  ok(after.jpg === before.jpg,
     `the export is byte-identical too -> ${after.jpg.length} chars both times`);
  const photo = await page.evaluate(() => {
    const p = window.__card.getState().photo;
    return p && p.img ? `${p.img.naturalWidth}x${p.img.naturalHeight}` : null;
  });
  ok(photo === '4x4', `the photograph itself was stored and decoded -> ${photo}`);

  /* ---------- 3. editing and deleting persist ---------- */

  await page.evaluate(() => window.__carousel.deleteCard(window.__carousel.idAt(2)));
  await page.waitForTimeout(300);
  await save();
  await reopen();
  s = await state();
  ok(s.count === 2 && s.styles.join() === 'headline,quote',
     `a deleted card stays deleted -> ${s.styles.join(', ')}`);

  /* ---------- 4. New asks, and only then clears ---------- */

  await page.click('#deleteAll');
  await page.waitForTimeout(200);
  const asked = await page.evaluate(() => ({
    pending: window.__carousel.pendingAll(),
    says: document.getElementById('railUndo').textContent,
    shown: !document.getElementById('railUndo').hidden,
  }));
  ok(asked.pending && asked.shown && /Delete all 2 cards and start over\?/.test(asked.says),
     `Delete all asks before it clears -> `
     + `"${asked.says.replace(/Delete allCancel$/, '').trim()}"`);

  await page.click('#deleteAllCancel');
  await page.waitForTimeout(200);
  s = await state();
  ok(!(await page.evaluate(() => window.__carousel.pendingAll())) && s.count === 2,
     `Cancel leaves the series alone -> ${s.count} cards`);

  // Escape is the other way out, the same one the per-card trash offers.
  await page.click('#deleteAll');
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => window.__carousel.pendingAll())),
     'and so is Escape');

  await page.click('#deleteAll');
  await page.waitForTimeout(150);
  await page.click('#deleteAllConfirm');
  await page.waitForTimeout(400);
  const fresh = await page.evaluate(() => ({
    count: window.__carousel.count(),
    temp: window.__carousel.isTemp(),
    headline: document.getElementById('edHeadline').textContent,
    photo: !!window.__card.getState().photo,
  }));
  ok(fresh.count === 0 && fresh.temp && !fresh.headline && !fresh.photo,
     'Delete all empties the carousel and loads a cleared card');
  await reopen();
  s = await state();
  ok(s.count === 0 && s.temp, `and the old series does not come back -> ${s.count} cards`);

  /* ---------- 5. the two workspaces keep separate drawers ---------- */

  await page.click('#edHeadline');
  await page.keyboard.type('Builder only');
  await page.waitForTimeout(350);
  await save();
  await open(FOOD);
  const food = await state();
  ok(food.count === 0 && food.temp,
     `a Builder series is not Cooking Club's -> ${food.count} cards there`);
  await open(URL);
  s = await state();
  ok(s.count === 1, `and the Builder's own is still there -> ${s.count} card`);
  await page.click('#deleteAll');
  await page.waitForTimeout(150);
  await page.click('#deleteAllConfirm');
  await page.waitForTimeout(300);

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await ctx.close();

  /* ---------- 6. with no store at all, the workspace is still a workspace ---------- */

  // A private window, blocked site data, a locked-down browser. The tool has
  // to open and work; it simply does not remember. Checked by taking
  // indexedDB away before any of the page's own scripts run.
  const ctx2 = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  const errs2 = [];
  p2.on('pageerror', (e) => errs2.push('JS: ' + e.message));
  await p2.addInitScript(() => {
    try { Object.defineProperty(window, 'indexedDB', { get: () => undefined }); } catch (e) { /* noop */ }
  });
  await p2.goto(URL, { waitUntil: 'networkidle' });
  await p2.waitForFunction(() => window.__carousel && window.__carousel.whenReady);
  await p2.evaluate(() => window.__carousel.whenReady());
  await p2.waitForTimeout(500);
  const none = await p2.evaluate(() => window.__carousel.hasStore());
  await p2.click('#edHeadline');
  await p2.keyboard.type('Still works');
  await p2.waitForTimeout(400);
  const usable = await p2.evaluate(() => ({
    count: window.__carousel.count(),
    text: document.getElementById('edHeadline').textContent,
  }));
  ok(!none, 'with no store the workspace reports none');
  // The whitespace is normalised because the canvas's own soft break may land
  // inside the typed phrase: the overlay carries the breaks the card chose,
  // swapped in for spaces, which is what keeps the caret on the glyphs.
  ok(usable.count === 1 && /Still\s+works/.test(usable.text),
     `and still edits and commits exactly as before -> ${usable.count} card, `
     + `"${usable.text.replace(/\s+/g, ' ').slice(0, 40)}"`);
  ok(errs2.length === 0, 'no js errors with the store gone'
     + (errs2.length ? ': ' + errs2.join(' | ') : ''));

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
