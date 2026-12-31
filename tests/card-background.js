// BACKGROUND COLOURS, AND TYPE THAT PICKS ITS OWN CONTRAST.
//
// The claims worth proving, in the order they decide the feature:
//
//   1. THE SIX ARE THE SUPPLIED FILES, DRAWN 1:1. Each arrives at exactly
//      1200x1500 -- the card's own size -- so the canvas reproduces the
//      artwork pixel for pixel with nothing scaled and nothing stretched.
//      Measured against the source file at 1,558 points per background: a
//      worst difference of ZERO on all six.
//   2. AUTOMATIC CONTRAST IS GATED ON A BACKGROUND THE WRITER CHOSE, which
//      is the whole reason `a14fcf56d18e9ea3`, `dadee5dc637029f2` and the
//      six default exports hold. Measured, the default Headline card draws
//      white at 2.29:1 over its own approved ground and scrim and the Quote
//      card at 2.42:1 -- so judging them would turn both charcoal and change
//      the reference design. The same gate `photoBehindLogo()` uses, for the
//      same recorded reason.
//   3. THE SAMPLE FOLLOWS THE TEXT, not an average of the picture. The proof
//      is the MIXED photograph -- white top half, near-black bottom -- whose
//      mean is a mid grey that would answer every placement the same way:
//      the card draws WHITE with the copy at the foot and CHARCOAL with it
//      at the head.
//   4. ONE DECISION FOR THE WHOLE GROUP, never per line or per word, and a
//      Blue or Red eyebrow survives it untouched.
//   5. THE GRADIENT TURNS ITSELF OFF over a colour, and the writer's
//      strength and height are kept, so a photograph coming back restores
//      them.
//   6. A PICK HOLDS UNTIL THE BACKGROUND OR THE COMPOSITION CHANGES, for the
//      TYPE AND THE LOCKUP TOGETHER -- the brief's section 4 is the list, and
//      ordinary editing never clears it.
//   7. THE PREVIEW IS THE FILE, with the artwork decoded before either.
//   8. A RECORD IS A FILE OR A COLOUR. The six here are supplied artwork; a
//      brand may instead declare flat hexes, and Jenna & Sheinelle declares
//      four -- its own gradient swatches as grounds. Drawn, that is a flat
//      fill with no scrim and nothing to fetch, and the SAME `bgChosen()`
//      gate then answers the type and the lockup against it.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/social-card/index.html`;
const JENNA = `${BASE}/social-templates/jenna-sheinelle/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

const WHITE = '#ffffff';
const CHARCOAL = '#363b43';

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 1000 } });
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
      tick: () => new Promise((s) => requestAnimationFrame(() => requestAnimationFrame(s))),
      // A flat or a split picture, so the backdrop under each line is exactly
      // what was asked for and a decision cannot be blamed on where the
      // sample fell.
      pic: (fn) => {
        const c = document.createElement('canvas');
        c.width = 1200; c.height = 1500;
        fn(c.getContext('2d'));
        return c.toDataURL('image/png');
      },
      load: (u) => new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i); i.onerror = rej;
        i.src = u;
      }),
      flat: (hex) => window.T.pic((q) => { q.fillStyle = hex; q.fillRect(0, 0, 1200, 1500); }),
      split: (top, bot) => window.T.pic((q) => {
        q.fillStyle = top; q.fillRect(0, 0, 1200, 760);
        q.fillStyle = bot; q.fillRect(0, 760, 1200, 740);
      }),
      photo: async (url) => {
        const img = await window.T.load(url);
        const api = window.__card;
        api.setState({ ...api.getState(),
          photo: { img, scaleMultiplier: 1, panX: 0, panY: 0 } });
        await window.T.tick(); await window.T.tick();
      },
      // The one active chip in a row, so the suite reads the control a writer
      // reads rather than the state behind it.
      lit: (id) => {
        const el = [...document.getElementById(id).children]
          .find((b) => b.classList.contains('active'));
        return el ? (el.dataset.bg || el.dataset.ink || el.dataset.logo) : null;
      },
      ev: (el, t) => el.dispatchEvent(new Event(t, { bubbles: true })),
    };
  });

  // ---- 1. the six are the supplied files, drawn 1:1
  const exact = await page.evaluate(async () => {
    const api = window.__card;
    const c = document.getElementById('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    const out = [];
    // Nothing but the artwork on the canvas: no type, no scrim. The lockup is
    // below y1400 and the sample stops there.
    const st = JSON.parse(JSON.stringify(api.getState()));
    api.setState({ ...api.getState(),
      shown: { ...api.getState().shown, eyebrow: false, dek: false, gradient: false } });
    ['edEyebrow', 'edHeadline', 'edDek'].forEach((id) => {
      const el = document.getElementById(id);
      el.textContent = '';
      window.T.ev(el, 'input');
    });
    for (const bg of api.BACKGROUNDS) {
      api.setBg(bg.key);
      await window.T.tick(); await window.T.tick();
      const src = await window.T.load(`../../assets/backgrounds/${bg.file}`);
      const ref = document.createElement('canvas');
      ref.width = 1200; ref.height = 1500;
      const rg = ref.getContext('2d', { willReadFrequently: true });
      rg.drawImage(src, 0, 0);
      let worst = 0, n = 0;
      for (let y = 10; y < 1400; y += 37) for (let x = 10; x < 1190; x += 29) {
        const a = g.getImageData(x, y, 1, 1).data;
        const d = rg.getImageData(x, y, 1, 1).data;
        worst = Math.max(worst, Math.abs(a[0] - d[0]), Math.abs(a[1] - d[1]), Math.abs(a[2] - d[2]));
        n++;
      }
      out.push({ bg: bg.key, natural: `${src.naturalWidth}x${src.naturalHeight}`,
                 canvas: `${c.width}x${c.height}`, worst, n });
    }
    api.setBg(null);
    // Put the template back, text and all, so the checks below start from the
    // card the page opens on.
    api.setState(st);
    await window.T.tick();
    return out;
  });
  ok(exact.length === 6 && exact.every((e) => e.natural === '1200x1500' && e.canvas === '1200x1500'),
     `six backgrounds, each the card's own 1200x1500 -> ${exact.map((e) => e.bg).join(' ')}`);
  ok(exact.every((e) => e.worst === 0),
     `drawn 1:1 off the supplied file, nothing scaled or stretched -> worst delta ` +
     `${Math.max(...exact.map((e) => e.worst))} over ${exact[0].n} points each`);

  // ---- 2. nothing is judged until the writer chooses a background
  const def = await page.evaluate(() => {
    const api = window.__card;
    return { ink: api.ink(), drawn: api.inkResolved(), auto: api.inkAuto(),
             logo: api.logo(), logoDrawn: api.logoResolved(), bg: api.bg() };
  });
  ok(def.ink === null && def.logo === null && def.bg === null && def.auto === null
     && def.drawn === WHITE && def.logoDrawn === 'white',
     `a new card is automatic and nothing is judged -> ink ${def.drawn}, lockup ${def.logoDrawn}, ` +
     `stored ${def.ink} / ${def.logo}`);

  // ---- 3. every background on every card that offers one
  const cards = await page.evaluate(async () => {
    const api = window.__card;
    const c = document.getElementById('canvas');
    const out = [];
    for (const style of ['headline', 'quote', 'text']) {
      api.setCardStyle(style);
      await window.T.tick();
      for (const bg of api.BACKGROUNDS) {
        api.setBg(bg.key);
        await window.T.tick(); await window.T.tick();
        out.push({ style, bg: bg.key, ink: api.inkResolved(), logo: api.logoResolved(),
                   grad: api.gradientOn(),
                   gradDisabled: document.getElementById('gradToggle').disabled,
                   size: `${c.width}x${c.height}`, chip: window.T.lit('bgRow'),
                   swatch: window.T.lit('inkRow'),
                   worst: Math.min(...api.inkRows().map((r) => r.ratio)) });
      }
      api.setBg(null);
      await window.T.tick();
    }
    api.setCardStyle('headline');
    await window.T.tick();
    return out;
  });
  ok(cards.length === 18 && cards.every((r) => r.ink === CHARCOAL),
     `all six grounds on Headline, Quote and Text set charcoal -> ${cards.length} of 18`);
  ok(cards.every((r) => r.logo === 'black'),
     'and the lockup follows the same decision -> black on every one');
  ok(cards.every((r) => !r.grad && r.gradDisabled),
     'the gradient is off and its switch is disabled over a colour');
  ok(cards.every((r) => r.size === '1200x1500'),
     'the card is still its own size -> 1200x1500');
  ok(cards.every((r) => r.chip === r.bg && r.swatch === CHARCOAL),
     'both rows say what is DRAWN: the ground lit and the charcoal swatch lit');
  // 4.5:1 is the brief's benchmark for body copy; measured under the type the
  // card actually drew, the six run 6.33 (Green) to 9.72 (yellow).
  ok(cards.every((r) => r.worst >= 4.5),
     `and charcoal clears 4.5:1 on all six -> worst ${Math.min(...cards.map((r) => r.worst)).toFixed(2)}:1`);

  // ---- 4. the sample follows the TEXT, not the picture's average
  const photos = await page.evaluate(async () => {
    const api = window.__card;
    const out = [];
    const cases = {
      light: window.T.flat('rgb(242,242,242)'),
      dark: window.T.flat('rgb(26,26,28)'),
      mixed: window.T.split('rgb(252,252,252)', 'rgb(16,16,18)'),
    };
    for (const [name, url] of Object.entries(cases)) {
      await window.T.photo(url);
      for (const place of ['original', 'top', 'center']) {
        api.setAlign(null, place);
        await window.T.tick(); await window.T.tick();
        out.push({ pic: name, place, ink: api.inkResolved(), logo: api.logoResolved() });
      }
    }
    api.setAlign(null, 'original');
    api.setState({ ...api.getState(), photo: null });
    await window.T.tick();
    return out;
  });
  const at = (pic, place) => photos.find((r) => r.pic === pic && r.place === place);
  ok(photos.filter((r) => r.pic === 'light').every((r) => r.ink === CHARCOAL),
     'a near-white photograph sets charcoal at every placement');
  ok(photos.filter((r) => r.pic === 'dark').every((r) => r.ink === WHITE),
     'a near-black one keeps white at every placement');
  // THE ONE THAT PROVES IT. The mixed picture's own mean is a mid grey, so an
  // average would answer all three the same; the type's own band does not.
  ok(at('mixed', 'original').ink === WHITE && at('mixed', 'top').ink === CHARCOAL
     && at('mixed', 'center').ink === CHARCOAL,
     `a light-top, dark-foot photograph is answered by the band the TYPE is in -> ` +
     `foot ${at('mixed', 'original').ink}, head ${at('mixed', 'top').ink}`);

  // ---- 5. one decision for the group, and an eyebrow override survives
  const eyebrow = await page.evaluate(async () => {
    const api = window.__card;
    api.setEyebrowInk('#2cc4f1');
    api.setBg('yellow');
    await window.T.tick(); await window.T.tick();
    const on = { stored: api.eyebrowInk(), resolved: api.eyebrowResolved(),
                 body: api.inkResolved(), rows: api.inkRows().length };
    api.setEyebrowInk(null);
    await window.T.tick(); await window.T.tick();
    const off = { resolved: api.eyebrowResolved(), body: api.inkResolved() };
    api.setBg(null);
    await window.T.tick();
    return { on, off };
  });
  ok(eyebrow.on.resolved === '#2cc4f1' && eyebrow.on.body === CHARCOAL,
     `a Blue eyebrow survives an automatic body -> eyebrow ${eyebrow.on.resolved}, ` +
     `body ${eyebrow.on.body}`);
  ok(eyebrow.off.resolved === CHARCOAL && eyebrow.off.body === CHARCOAL,
     'and an automatic eyebrow follows the body it inherits -> both charcoal');

  // ---- 6. the round trip keeps the photograph, its crop and the gradient
  const trip = await page.evaluate(async () => {
    const api = window.__card;
    const img = await window.T.load(window.T.flat('rgb(26,26,28)'));
    api.setState({ ...api.getState(),
      photo: { img, scaleMultiplier: 1.6, panX: 0.07, panY: -0.04 },
      grad: { strength: 0.42, height: 0.61 } });
    await window.T.tick(); await window.T.tick();
    const read = () => ({ pan: api.bgPan(), grad: { ...api.getState().grad },
                          on: api.gradientOn() });
    const before = read();
    api.setBg('green'); await window.T.tick(); await window.T.tick();
    const during = read();
    api.setBg(null); await window.T.tick(); await window.T.tick();
    const after = read();
    api.setState({ ...api.getState(), photo: null });
    await window.T.tick();
    return { before, during, after };
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(same(trip.before.pan, trip.during.pan) && same(trip.before.pan, trip.after.pan),
     `a colour never touches the photograph or its crop -> ` +
     `zoom ${trip.after.pan.zoom}, pan ${trip.after.pan.panX}/${trip.after.pan.panY}`);
  ok(same(trip.before.grad, trip.during.grad) && trip.during.on === false
     && trip.after.on === true,
     `the gradient's own settings are kept while it is off -> ` +
     `${JSON.stringify(trip.after.grad)}, drawn again on the way back`);

  // ---- 7. a pick holds until the background or the composition changes
  const trig = await page.evaluate(async () => {
    const api = window.__card;
    const out = [];
    const light = window.T.flat('rgb(242,242,242)');
    const run = async (name, fn) => {
      api.setBg(null);
      await window.T.photo(light);
      api.setInk('#ffffff');
      api.setLogo('white');
      await window.T.tick();
      const before = { ink: api.ink(), logo: api.logo() };
      await fn();
      await window.T.tick(); await window.T.tick();
      out.push({ name, before, after: { ink: api.ink(), logo: api.logo() },
                 drawn: api.inkResolved(), chips: [window.T.lit('inkRow'), window.T.lit('logoRow')] });
    };
    await run('a colour is chosen', async () => api.setBg('red'));
    await run('the photograph is replaced', async () => {
      const f = document.querySelector('#uploadRow .file-input');
      const cv = document.createElement('canvas');
      cv.width = 8; cv.height = 10;
      const blob = await new Promise((s) => cv.toBlob(s, 'image/png'));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'x.png', { type: 'image/png' }));
      f.files = dt.files;
      window.T.ev(f, 'change');
      await new Promise((s) => setTimeout(s, 300));
    });
    await run('it is zoomed', async () => {
      const z = document.querySelector('#uploadRow input[type=range]');
      z.value = '1.4'; window.T.ev(z, 'input');
    });
    await run('it is panned', async () => {
      const c = document.getElementById('canvas');
      const r = c.getBoundingClientRect();
      const at = (t, dx, dy) => c.dispatchEvent(new PointerEvent(t, { bubbles: true,
        pointerId: 1, clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy }));
      at('pointerdown', 0, 0); at('pointermove', 25, 15); at('pointerup', 25, 15);
    });
    await run('the gradient is switched', async () => {
      const t = document.getElementById('gradToggle');
      t.checked = !t.checked; window.T.ev(t, 'change');
    });
    await run('its strength moves', async () => {
      const s = document.getElementById('gradStrength');
      s.value = '0.9'; window.T.ev(s, 'input');
    });
    await run('its height moves', async () => {
      const h = document.getElementById('gradHeight');
      h.value = '0.8'; window.T.ev(h, 'input');
    });
    await run('Place moves', async () => {
      [...document.querySelectorAll('#alignY button')].find((b) => b.dataset.v === 'top').click();
    });
    await run('Align moves', async () => {
      [...document.querySelectorAll('#alignX button')].find((b) => b.dataset.v === 'left').click();
    });
    api.setAlign('center', 'original');
    api.setBg(null);
    await window.T.tick();
    return out;
  });
  ok(trig.length === 9 && trig.every((t) => t.before.ink === WHITE && t.before.logo === 'white'),
     `nine triggers, each driven through its own control -> ${trig.map((t) => t.name.split(' ')[0]).join(', ')}`);
  ok(trig.every((t) => t.after.ink === null && t.after.logo === null),
     'every one hands BOTH picks back, so automatic decides again');
  ok(trig.every((t) => t.chips[0] === t.drawn),
     'and the swatch follows the colour that was resolved, not the one that was pinned');

  // ---- 8. ordinary work never clears a pick
  const keeps = await page.evaluate(async () => {
    const api = window.__card;
    await window.T.photo(window.T.flat('rgb(242,242,242)'));
    api.setInk('#ffffff');
    api.setLogo('white');
    await window.T.tick(); await window.T.tick();
    const out = {};
    const head = document.getElementById('edHeadline');
    head.textContent = 'Something else entirely for this card';
    window.T.ev(head, 'input');
    await window.T.tick(); await window.T.tick();
    out.typing = { ink: api.ink(), logo: api.logo(), drawn: api.inkResolved() };
    document.getElementById('fontSelect').value = 'serif';
    window.T.ev(document.getElementById('fontSelect'), 'change');
    await window.T.tick(); await window.T.tick();
    out.font = { ink: api.ink(), logo: api.logo() };
    const saved = api.getState();
    api.setState(saved);
    await window.T.tick(); await window.T.tick();
    out.reload = { ink: api.ink(), logo: api.logo(), drawn: api.inkResolved() };
    document.getElementById('fontSelect').value = 'sans';
    window.T.ev(document.getElementById('fontSelect'), 'change');
    api.setState({ ...api.getState(), photo: null, ink: null, logoKey: null });
    await window.T.tick();
    return out;
  });
  ok(keeps.typing.ink === WHITE && keeps.typing.logo === 'white' && keeps.typing.drawn === WHITE,
     `typing never hands a pick back -> white kept on a near-white picture`);
  ok(keeps.font.ink === WHITE && keeps.font.logo === 'white',
     'nor does an unrelated control -> the font select');
  ok(keeps.reload.ink === WHITE && keeps.reload.logo === 'white',
     'and a saved card comes back on the colours it was saved with');

  // ---- 9. the preview is the file
  const exp = await page.evaluate(async () => {
    const api = window.__card;
    const c = document.getElementById('canvas');
    const g = c.getContext('2d', { willReadFrequently: true });
    api.setBg('purple');
    await window.T.tick(); await window.T.tick();
    const ready = api.bgReady();
    const url = await api.exportURL();
    const im = await window.T.load(url);
    const cv = document.createElement('canvas');
    cv.width = 1200; cv.height = 1500;
    const cg = cv.getContext('2d', { willReadFrequently: true });
    cg.drawImage(im, 0, 0);
    let worst = 0;
    for (let y = 20; y < 1480; y += 53) for (let x = 20; x < 1180; x += 41) {
      const a = g.getImageData(x, y, 1, 1).data, d = cg.getImageData(x, y, 1, 1).data;
      worst = Math.max(worst, Math.abs(a[0] - d[0]), Math.abs(a[1] - d[1]), Math.abs(a[2] - d[2]));
    }
    const saved = api.getState();
    api.setBg(null);
    await window.T.tick();
    api.setState(JSON.parse(JSON.stringify(saved)));
    await window.T.tick(); await window.T.tick();
    const back = { bg: api.bg(), ink: api.inkResolved(), logo: api.logoResolved(),
                   grad: api.gradientOn(), chip: window.T.lit('bgRow'),
                   size: `${im.naturalWidth}x${im.naturalHeight}` };
    api.setBg(null);
    await window.T.tick();
    return { ready, worst, back };
  });
  ok(exp.ready && exp.worst <= 6,
     `the exported file is the canvas, with the artwork decoded first -> ` +
     `worst JPEG delta ${exp.worst} of 255`);
  ok(exp.back.bg === 'purple' && exp.back.ink === CHARCOAL && exp.back.logo === 'black'
     && exp.back.grad === false && exp.back.chip === 'purple',
     `a reopened card carries the ground, the resolved colours and the chip -> ` +
     `${exp.back.bg}, ${exp.back.ink}, ${exp.back.logo}`);

  // ---- 10. nothing reaches the Meme card or the Commercial Break family
  const off = await page.evaluate(async () => {
    const api = window.__card;
    // Read the way the rest of the suite reads a hidden group: the panel and
    // the group both carry [hidden], and `.control-group` sets display:flex,
    // so an author rule is what actually hides it.
    const vis = () => [...document.querySelectorAll('.card-tools .tool-panel:not([hidden]) .control-group:not([hidden])')]
      .map((g) => [...g.classList].find((c) => c.startsWith('ctl-')));
    const out = {};
    // Through the RAIL, not through the engine: `assets/carousel.js` is what
    // applies `data-styles`, so driving the engine's own setter would read a
    // toolbar nobody had re-synced.
    for (const style of ['headline', 'quote', 'text', 'meme']) {
      window.__carousel.setStyle(style);
      await new Promise((s2) => setTimeout(s2, 150));
      out[style] = vis().includes('ctl-bg');
    }
    window.__carousel.setStyle('meme');
    await new Promise((s2) => setTimeout(s2, 150));
    // A meme card's captions carry their own ink and must not be judged.
    api.setBg('yellow');
    await window.T.tick(); await window.T.tick();
    out.memeStoredBg = api.bg();
    out.memeAuto = api.inkAuto();
    api.setBg(null);
    window.__carousel.setStyle('headline');
    await new Promise((s2) => setTimeout(s2, 150));
    return out;
  });
  ok(off.headline && off.quote && off.text && !off.meme,
     `the control is on Headline, Quote and Text and not on Meme`);
  ok(off.memeAuto === null,
     'and a meme card is never judged, whatever its state carries');

  // ---- 11. A BRAND DECLARES ITS OWN, AND A RECORD MAY BE A COLOUR
  //
  // This asserted the OPPOSITE until Jenna & Sheinelle was given grounds of
  // its own: `backgrounds === 0`, no row and no group, on the stated grounds
  // that the six TODAY files "were not designed against that brand's approved
  // palette". THAT REASONING IS UNCHANGED and is why the six are still not
  // offered there; what changed is the DATA -- that brand now declares FOUR of
  // its own, its approved gradient swatches as flat hexes. A brand that
  // declares none still gets no control, which the Commercial Break workspace
  // exercises (`tests/franchises.js`), so the `BRAND.key ? [] : [the six]`
  // fallback is still covered.
  const jp = await ctx.newPage();
  jp.on('pageerror', (e) => errs.push('JS(J): ' + e.message));
  await jp.goto(JENNA, { waitUntil: 'networkidle' });
  await jp.waitForFunction(() => window.__card, { timeout: 20000 });
  await jp.waitForTimeout(900);
  const jenna = await jp.evaluate(() => ({
    recs: window.__card.BACKGROUNDS,
    sw: (window.__brand.swatches || []).map((s) => `${s.key}:${s.hex}`),
    row: !!document.getElementById('bgRow'),
    wide: (document.querySelector('.ctl-bg') || { getBoundingClientRect: () => ({ width: 0 }) })
      .getBoundingClientRect().width,
  }));
  ok(jenna.recs.length === 4 && jenna.row && jenna.wide > 0,
     `that brand declares four of its own and the control is on screen -> `
     + `${jenna.recs.length} grounds, ${Math.round(jenna.wide)}px wide`);
  // THE SAME PALETTE, checked rather than asserted: the keys and the hexes
  // are the gradient swatches' own, so a colour added to one list and not the
  // other is a visible mismatch here.
  ok(jenna.recs.map((b) => `${b.key}:${b.hex}`).join() === jenna.sw.join()
     && jenna.recs.every((b) => b.hex && !b.file),
     `they ARE the gradient palette, as colours rather than artwork -> ${jenna.sw.join(' ')}`);

  // THE CARD DRAWS THE COLOUR, edge to edge, with no scrim on it -- read off
  // the canvas rather than from the record, and sampled at the corner AND the
  // centre so a gradient still being drawn over it could not pass.
  const flat = await jp.evaluate(async () => {
    const out = [];
    for (const b of window.__card.BACKGROUNDS) {
      window.__card.setBg(b.key);
      await new Promise((s) => setTimeout(s, 90));
      await new Promise((s) => requestAnimationFrame(() => s()));
      const c = document.getElementById('canvas').getContext('2d');
      const at = (x, y) => { const d = c.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
      const want = [1, 3, 5].map((i) => parseInt(b.hex.slice(i, i + 2), 16));
      const same = (p) => p.every((v, i) => v === want[i]);
      out.push({ key: b.key, ok: same(at(3, 3)) && same(at(1196, 1496)) && same(at(600, 700)),
                 ready: window.__card.bgReady(), corner: at(3, 3).join(',') });
    }
    window.__card.setBg(null);
    await new Promise((s) => setTimeout(s, 120));
    return out;
  });
  ok(flat.every((f) => f.ok),
     `each is drawn as a flat ground, corner to corner -> `
     + flat.map((f) => `${f.key} rgb(${f.corner})`).join(', '));
  // A COLOUR IS READY BY CONSTRUCTION: there is no file, so `bgImg()` is null,
  // `bgReady()` is true and the export never waits on one.
  ok(flat.every((f) => f.ready),
     'a colour needs no fetch, so an export never waits on one');

  ok(errs.length === 0, `no js errors${errs.length ? ' -> ' + errs.join(' | ') : ''}`);

  await br.close();
  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})();
