// The things that must not move. The card's own pixels, the bytes it
// exports, and the shape of the workspace around it.
//
// These numbers are the ones recorded in CLAUDE.md. They are not arbitrary
// baselines: a14fcf56d18e9ea3 is the reference design as the card renders it,
// and dadee5dc637029f2 is that same frame encoded at the quality the tool
// ships. If a change is meant to preserve the existing design, these hold.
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
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(900);

  // ---- the card renders what it has always rendered
  const px = await page.evaluate(async () => {
    const d = document.getElementById('canvas').getContext('2d').getImageData(0, 0, 1200, 1500).data;
    const b = await crypto.subtle.digest('SHA-256', d);
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  });
  ok(px === 'a14fcf56d18e9ea3', `the default card's canvas pixels -> ${px}`);

  const exp = await page.evaluate(async () => {
    const u = window.__card.exportURL().split(',')[1];
    const bin = Uint8Array.from(atob(u), (ch) => ch.charCodeAt(0));
    const b = await crypto.subtle.digest('SHA-256', bin);
    return { hash: Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16),
             kb: Math.round(bin.length / 1024) };
  });
  ok(exp.hash === 'dadee5dc637029f2', `the default card's exported bytes -> ${exp.hash} (${exp.kb} KB)`);

  // ---- the export is full-colour, which is why the quality is 1
  const sampling = await page.evaluate(() => {
    const u = window.__card.exportURL().split(',')[1];
    const b = Uint8Array.from(atob(u.slice(0, 4000)), (ch) => ch.charCodeAt(0));
    for (let i = 2; i < b.length - 12; ) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
        const n = b[i + 9], comps = [];
        for (let c = 0; c < n; c++) comps.push(`${b[i + 11 + c * 3] >> 4}x${b[i + 11 + c * 3] & 15}`);
        return comps.join(' ');
      }
      if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return '?';
  });
  ok(sampling === '1x1 1x1 1x1', `the export keeps full-resolution colour (4:4:4) -> ${sampling}`);

  // ---- the editorial line-breaking pass is on, and has no control
  // It lost its checkbox: it is gated on a genuine fault and does nothing
  // otherwise, so the switch only ever bought a widow. With no UI left, this
  // is what says the behaviour is still there.
  const typeset = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    document.getElementById('fontSelect').value = 'serif';
    document.getElementById('fontSelect').dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 300));
    const text = 'A Decision on the Downtown Redevelopment System';
    window.__card.setTypeset(false);
    el.textContent = text; el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 350));
    const greedy = window.__card.layout().headLines.slice();
    window.__card.setTypeset(true);
    await new Promise(r => setTimeout(r, 350));
    const polished = window.__card.layout().headLines.slice();
    return { greedy, polished, on: window.__card.typeset(),
             control: !!document.getElementById('typesetToggle') };
  });
  ok(!typeset.control && typeset.on,
     'the Typeset control is gone and the pass is on');
  ok(typeset.greedy[typeset.greedy.length - 1] === 'System'
     && typeset.polished[typeset.polished.length - 1] !== 'System',
     `and it still does its job: greedy strands "${typeset.greedy[typeset.greedy.length - 1]}", ` +
     `the pass gives ${JSON.stringify(typeset.polished)}`);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(700);

  // ---- the workspace fits, and the card keeps its shape
  for (const [w, h] of [[1440, 900], [1280, 900], [1100, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    const fit = await page.evaluate(() => {
      const stage = document.querySelector('.card-stage').getBoundingClientRect();
      const ex = document.querySelector('.export-panel').getBoundingClientRect();
      return {
        aspect: +(stage.width / stage.height).toFixed(3),
        exportBottom: Math.round(ex.bottom), vh: window.innerHeight,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    ok(Math.abs(fit.aspect - 0.8) < 0.01 && fit.exportBottom <= fit.vh && !fit.overflowX,
       `${w}x${h}: card still 4:5, download row on screen (${fit.exportBottom} of ${fit.vh}), no sideways scroll`);
  }

  // ---- narrow windows stack instead of overlapping
  // Without this the style bar sits on top of the card and a click on the
  // card's top-left corner lands on a style button.
  for (const w of [1040, 760, 420]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const cv = document.getElementById('canvas').getBoundingClientRect();
      const el = document.elementFromPoint(cv.x + 20, cv.y + 20);
      return { hits: el ? (el.id || el.className) : null,
               overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
               canvasW: Math.round(cv.width) };
    });
    ok(m.hits === 'canvas' && !m.overflowX,
       `${w}px: the card's top-left corner is the card, not a control (${m.hits}), canvas ${m.canvasW}px wide`);
  }

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
