// THE LOCKUP PICKS ITS OWN COLOUR OVER A PHOTOGRAPH.
//
// The claims worth proving, in the order they decide the feature:
//
//   1. WITH NO PHOTOGRAPH NOTHING IS JUDGED, so every default card draws the
//      mark it always drew. That is the whole reason the recorded hashes
//      hold, and it is a property of the GATE rather than of a threshold
//      that happens to clear them -- measured, white sits at 3.95:1 on a
//      default headline card against black's 4.13, and at 1.24:1 on a
//      default meme card whose white mark is the approved reference. Either
//      "whichever reads better" or a 3:1 bar would flip one of them.
//   2. WITH ONE IT FLIPS, read off the DRAWN PIXELS and never off state: a
//      picture is not a variable.
//   3. A PIN WINS and survives a reload, and ordinary work never overrides
//      it -- but it is handed back when the BACKGROUND OR THE COMPOSITION
//      changes, which is one rule shared with the type's own pick. See
//      `tests/card-background.js` for all nine of those triggers.
//   4. NOTHING IS SAID ABOUT IT. The lockup is branding, not copy, so there
//      is nothing for a writer to fix and a note would only nag.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;
const JENNA = `${BASE}/social-templates/jenna-sheinelle/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/typekit|TUNNEL|favicon/.test(m.text())) errs.push('CON: ' + m.text());
  });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card, { timeout: 20000 });
  await page.waitForTimeout(700);

  await page.evaluate(() => {
    window.T = {
      // A flat picture, so the backdrop under the mark is exactly the colour
      // asked for and the decision cannot be blamed on where the sample fell.
      flat: (hex) => {
        const c = document.createElement('canvas');
        c.width = 1200; c.height = 1500;
        const q = c.getContext('2d');
        q.fillStyle = hex; q.fillRect(0, 0, 1200, 1500);
        return c.toDataURL('image/png');
      },
      load: (hex) => new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i); i.onerror = rej;
        i.src = window.T.flat(hex);
      }),
      // WHICH MARK IS ON THE CANVAS, from its own drawn box. Both committed
      // lockups are flat -- white is 255,255,255 over all 37,659 of its
      // inked pixels and black is 0,0,0 over 37,296 -- so the extremes
      // inside the box say which artwork was painted there.
      mark: () => {
        const box = window.__card.logoMarkRect();
        const g = document.getElementById('canvas').getContext('2d');
        const d = g.getImageData(Math.round(box.x0), Math.round(box.y0),
          Math.round(box.x1 - box.x0), Math.round(box.h)).data;
        let lo = 255, hi = 0;
        for (let i = 0; i < d.length; i += 4) {
          const L = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          if (L < lo) lo = L;
          if (L > hi) hi = L;
        }
        return { lo: Math.round(lo), hi: Math.round(hi) };
      },
      // `scrim` is the gradient checkbox. It matters more than anything else
      // here: with it ON the backdrop under the mark is the SCRIM rather than
      // the picture, so white never falls short however bright the photograph
      // is. A flip test that left it on would be testing the scrim.
      put: async (style, hex, scrim) => {
        window.__carousel.setStyle(style);
        await new Promise((r) => setTimeout(r, 500));
        const img = await window.T.load(hex);
        const api = window.__card;
        if (style === 'meme') api.meme.setPanelImage(0, img);
        else api.setState({ ...api.getState(),
          photo: { img, scaleMultiplier: 1, panX: 0, panY: 0 },
          shown: { ...api.getState().shown, gradient: scrim !== false } });
        await new Promise((r) => setTimeout(r, 600));
        return { stored: api.logo(), drawn: api.logoResolved(), auto: api.logoAuto(), px: window.T.mark() };
      },
      chips: () => [...document.querySelectorAll('.logo-pick')]
        .filter((b) => b.classList.contains('active')).map((b) => b.dataset.logo),
      notes: () => ({
        ink: (document.getElementById('inkNote') || { textContent: '' }).textContent.trim(),
        size: (document.getElementById('sizeNote') || { textContent: '' }).textContent.trim(),
      }),
    };
  });

  /* ---------------- 1. NO PHOTOGRAPH, NO JUDGEMENT ---------------- */

  // Asserted per style rather than inferred from the hash, so a failure says
  // WHICH card moved. These are the colours blankDoc() used to write down.
  const WANT = { headline: 'white', quote: 'white', text: 'black', meme: 'white' };
  const bare = [];
  for (const style of Object.keys(WANT)) {
    const r = await page.evaluate(async (s) => {
      window.__carousel.setStyle(s);
      await new Promise((r) => setTimeout(r, 600));
      const api = window.__card;
      return { stored: api.logo(), drawn: api.logoResolved(), auto: api.logoAuto() };
    }, style);
    if (r.drawn !== WANT[style]) bare.push(`${style}: ${r.drawn} not ${WANT[style]}`);
    // Nothing was judged at all, which is the gate rather than the outcome.
    if (r.auto !== null) bare.push(`${style}: judged with no photograph`);
    // And a new card is born AUTOMATIC, or the check could never fire on it.
    if (r.stored !== null) bare.push(`${style}: born pinned as ${r.stored}`);
  }
  ok(!bare.length,
     `with no photograph nothing is judged and every default card keeps its`
     + ` own mark -- white / white / black / white`
     + `${bare.length ? ' -> ' + bare.join('; ') : ''}`);

  /* ---------------- 2. WITH ONE, IT FLIPS ---------------- */

  const flips = [];
  for (const style of ['headline', 'quote', 'meme']) {
    const bright = await page.evaluate(([s, h]) => window.T.put(s, h, false), [style, '#fbfbfb']);
    // A near-white picture takes the BLACK mark, and the black ink is on the
    // canvas to prove it rather than in a variable.
    if (bright.drawn !== 'black') flips.push(`${style}: bright kept ${bright.drawn}`);
    if (bright.px.lo > 20) flips.push(`${style}: no black ink drawn (lo ${bright.px.lo})`);
    if (bright.stored !== null) flips.push(`${style}: a flip pinned the card`);

    const dark = await page.evaluate(([s, h]) => window.T.put(s, h, false), [style, '#101010']);
    if (dark.drawn !== 'white') flips.push(`${style}: dark took ${dark.drawn}`);
    if (dark.px.hi < 235) flips.push(`${style}: no white ink drawn (hi ${dark.px.hi})`);
  }
  ok(!flips.length,
     `white that cannot be read is replaced, and the ink on the canvas says`
     + ` so${flips.length ? ' -> ' + flips.join('; ') : ''}`);

  // AND THE CASE THE RULE DECLINES, which is the half that was got wrong
  // first and is pinned here so it cannot come back. WITH THE SCRIM ON the
  // backdrop under the mark is the scrim rather than the picture: measured
  // across flat photographs from black to white it moves only from
  // rgb(83,95,104) to rgb(121,133,142), and white never falls below
  // **3.76:1**. A "whichever reads better" rule still flipped there, from
  // photo 190 up -- swapping the mark on a card whose type above it is all
  // white and reads perfectly. It must not.
  const scrimmed = [];
  for (const style of ['headline', 'quote']) {
    const r = await page.evaluate(([s, h]) => window.T.put(s, h, true), [style, '#ffffff']);
    if (r.drawn !== 'white') scrimmed.push(`${style}: flipped to ${r.drawn} under the scrim`);
    if (r.px.hi < 235) scrimmed.push(`${style}: no white ink drawn (hi ${r.px.hi})`);
  }
  ok(!scrimmed.length,
     `with the scrim on, a pure white photograph does NOT flip the mark --`
     + ` white still reads 3.76:1 there`
     + `${scrimmed.length ? ' -> ' + scrimmed.join('; ') : ''}`);

  // AND IT SAYS NOTHING. No warning, by request: the lockup is branding and
  // there is nothing for a writer to do about it.
  const quiet = await page.evaluate(() => window.T.notes());
  ok(!quiet.ink && !quiet.size,
     `a card that flipped shows no note -> ink "${quiet.ink}", size "${quiet.size}"`);

  /* ---------------- 3. A PIN WINS ---------------- */

  const pin = await page.evaluate(async () => {
    const api = window.__card;
    await window.T.put('headline', '#fbfbfb', false);   // automatic -> black
    const auto = { drawn: api.logoResolved(), chips: window.T.chips() };
    // THE WRITER CLICKS, over the same bright picture.
    [...document.querySelectorAll('.logo-pick')].find((b) => b.dataset.logo === 'white').click();
    await new Promise((r) => setTimeout(r, 500));
    const pinned = { stored: api.logo(), drawn: api.logoResolved(), px: window.T.mark(),
                     chips: window.T.chips() };
    // It survives being put away and taken out again.
    const saved = api.getState();
    api.setState({ ...saved, logoKey: null, photo: null });
    await new Promise((r) => setTimeout(r, 300));
    api.setState(saved);
    await new Promise((r) => setTimeout(r, 500));
    return { auto, pinned, back: { stored: api.logo(), drawn: api.logoResolved() } };
  });
  ok(pin.auto.drawn === 'black' && pin.auto.chips.join() === 'black',
     `the row says which colour is DRAWN, not which is stored -> automatic`
     + ` lit "${pin.auto.chips.join()}"`);
  ok(pin.pinned.stored === 'white' && pin.pinned.drawn === 'white'
     && pin.pinned.px.hi >= 235 && pin.pinned.chips.join() === 'white',
     `a click pins, and ordinary work never overrides it -> drew white on a`
     + ` near-white picture (hi ${pin.pinned.px.hi})`);
  ok(pin.back.stored === 'white' && pin.back.drawn === 'white',
     `and the pin survives a reload -> ${pin.back.stored}`);

  // THE PIN'S LIFETIME CHANGED when the background colours landed: it used to
  // be permanent on a card, and the type's pick and the lockup's were asked
  // to share ONE rule instead -- a manual pick holds until a relevant
  // background or layout change, then automatic takes over again. The list is
  // the brief's own, and `tests/card-background.js` drives all nine of them;
  // the one checked HERE is the one this suite is about, so the change is
  // visible where the old claim stood.
  const release = await page.evaluate(async () => {
    const api = window.__card;
    await window.T.put('headline', '#101014', false);   // automatic -> white
    [...document.querySelectorAll('.logo-pick')].find((b) => b.dataset.logo === 'black').click();
    await new Promise((r) => setTimeout(r, 400));
    const pinned = { stored: api.logo(), drawn: api.logoResolved() };
    // A BACKGROUND CHANGE, through the control a writer uses.
    const z = document.querySelector('#uploadRow input[type=range]');
    z.value = '1.4';
    z.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    return { pinned, after: { stored: api.logo(), drawn: api.logoResolved() } };
  });
  ok(release.pinned.stored === 'black' && release.after.stored === null
     && release.after.drawn === 'white',
     `and a background change hands it back -> pinned "${release.pinned.stored}", `
     + `then automatic again drawing "${release.after.drawn}"`);

  // A RECORD SAVED BEFORE THIS carries an explicit colour, so it comes back
  // PINNED. That is the stated limit rather than a fault: nothing a writer
  // already approved is changed under them.
  const legacy = await page.evaluate(async () => {
    const api = window.__card;
    await window.T.put('headline', '#fbfbfb', false);
    api.setState({ ...api.getState(), logoKey: 'white' });
    await new Promise((r) => setTimeout(r, 500));
    return { stored: api.logo(), drawn: api.logoResolved() };
  });
  ok(legacy.stored === 'white' && legacy.drawn === 'white',
     `a card saved before this stays on the colour it was saved with`);

  await page.close();

  /* ---------------- 4. A BRAND WITH ONE LOCKUP ---------------- */

  // Jenna & Sheinelle supplies white alone, so there is nothing to choose and
  // automatic must be inert -- the "a control with one answer" rule that
  // workspace already follows by hiding its Logo row.
  const jp = await ctx.newPage();
  jp.on('pageerror', (e) => errs.push('JS(jenna): ' + e.message));
  await jp.goto(JENNA, { waitUntil: 'networkidle' });
  await jp.waitForFunction(() => window.__card, { timeout: 20000 });
  await jp.waitForTimeout(900);
  const one = await jp.evaluate(async () => {
    const api = window.__card;
    const flat = (hex) => {
      const c = document.createElement('canvas');
      c.width = 1200; c.height = 1500;
      const q = c.getContext('2d'); q.fillStyle = hex; q.fillRect(0, 0, 1200, 1500);
      return c.toDataURL('image/png');
    };
    const img = await new Promise((r, j) => {
      const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = flat('#fbfbfb');
    });
    api.setState({ ...api.getState(), photo: { img, scaleMultiplier: 1, panX: 0, panY: 0 },
      shown: { ...api.getState().shown, gradient: false } });
    await new Promise((r) => setTimeout(r, 600));
    return { logos: api.LOGOS.length, drawn: api.logoResolved(), auto: api.logoAuto() };
  });
  ok(one.logos === 1 && one.drawn === 'white' && one.auto === null,
     `a brand with one lockup is never judged -> ${one.logos} lockup, drew`
     + ` ${one.drawn}`);
  await jp.close();

  ok(!errs.length, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
