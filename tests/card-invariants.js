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

  // ---- the scrim's reach, and that nothing below the pivot moved
  // Half of this is a statement that nothing changed: at and below the
  // design's own 0.70 the gradient's colour is the same integers it was
  // before the deep end existed. Above it the target travels to --gray-800,
  // which is the range the slider did not have.
  const scrim = await page.evaluate(async () => {
    const ctx = document.getElementById('canvas').getContext('2d');
    // Sampled at x = 20: outside the 100px text box, so it is the backdrop
    // itself rather than a glyph, whatever the copy does.
    const band = (y) => { const d = ctx.getImageData(20, y, 1, 1).data; return [d[0], d[1], d[2]]; };
    const set = async (v) => {
      const r = document.getElementById('gradStrength');
      r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => setTimeout(res, 260));
      return window.__card.gradientColour();
    };
    const out = {};
    for (const v of [0.25, 0.5, 0.7, 0.85, 1]) out[v] = await set(v);
    out.lum = [0.7, 0.85, 1].map((v) => out[v].reduce((a, b) => a + b, 0));
    // The ramp, read off the rendered pixels high in the scrim rather than
    // off the exponent: this is what "reaches higher" has to mean.
    await set(0.7); out.high70 = band(1000); out.foot70 = band(1495);
    await set(1);   out.high100 = band(1000); out.foot100 = band(1495);
    await set(0.7);
    return out;
  });
  ok(String(scrim[0.25]) === '164,193,204' && String(scrim[0.5]) === '128,148,159'
     && String(scrim[0.7]) === '98,112,122',
     `below the pivot the scrim's colour is exactly what it always was `
     + `-> ${scrim[0.5]} at half, ${scrim[0.7]} at the design's 0.70`);
  ok(String(scrim[1]) === '11,13,16',
     `and full strength reaches near-black -> rgb(${scrim[1]}), where it stopped at 54,59,67`);
  ok(scrim.lum[0] > scrim.lum[1] && scrim.lum[1] > scrim.lum[2],
     `darkening all the way up the slider, not in a step -> ${scrim.lum.join(' > ')}`);

  // ---- ONE GRADIENT COLOUR, and no way to choose another
  // The eyedropper and the Auto chip were removed by request. The colour
  // that was left is the one the reference card already used, which is why
  // the hashes above are untouched -- but the check that matters is that a
  // card WITH a photograph now gets the same colour as one without, since
  // that is the half of the behaviour that changed.
  const before = await page.evaluate(() => window.__card.gradientColour().slice());
  // A photograph the old sampler would have read a strong colour from,
  // uploaded through the card's own file input rather than an engine hook,
  // so this is the path a writer actually takes.
  await page.setInputFiles('#file-0', {
    name: 'green.png', mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN0+c/wHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      'base64'),
  });
  await page.waitForTimeout(600);
  const oneColour = await page.evaluate(async () => {
    return {
      after: window.__card.gradientColour().slice(),
      photoOn: !!window.__card.bgPan(),
      controls: ['dropperBtn', 'colourDot', 'colourText', 'colourChip', 'colourReset', 'loupe']
        .filter((id) => document.getElementById(id)),
      api: ['picked', 'picking', 'sampleAt'].filter((k) => typeof window.__card[k] === 'function'),
      stillHasGradient: !!document.getElementById('gradToggle'),
      stillHasSliders: !!document.getElementById('gradStrength') && !!document.getElementById('gradHeight'),
    };
  });
  ok(oneColour.photoOn && String(before) === String(oneColour.after),
     `a photograph no longer changes the scrim's colour -> rgb(${oneColour.after}) with an `
     + `image on the card, the same as without one`);
  ok(oneColour.controls.length === 0 && oneColour.api.length === 0,
     `and there is nothing left to choose a colour with -> ${oneColour.controls.length} controls, `
     + `${oneColour.api.length} engine hooks`);
  ok(oneColour.stillHasGradient && oneColour.stillHasSliders,
     'while the switch, Strength and Height are all still there');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__card && window.__card.layout().headBaselines.length);
  await page.waitForTimeout(600);
  ok(Math.abs(scrim.foot100[0] - 12) <= 2 && Math.abs(scrim.foot70[0] - 99) <= 2,
     `the card's foot goes rgb(${scrim.foot70}) at the design's strength to `
     + `rgb(${scrim.foot100}) at full`);
  // The easing eases with it, so the density arrives up the band and not only
  // at the bottom. Without it this sample would sit around 141.
  ok(Math.abs(scrim.high70[0] - 168) <= 2 && Math.abs(scrim.high100[0] - 124) <= 3,
     `and the scrim reaches higher: behind the headline's first line `
     + `rgb(${scrim.high70}) at 0.70 against rgb(${scrim.high100}) at full`);
  await page.evaluate(async () => {
    const r = document.getElementById('gradStrength');
    r.value = '0.7'; r.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((res) => setTimeout(res, 250));
  });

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
  // The thing that must stay above the fold is the FILMSTRIP now. It was
  // the download row, which the redesign moved into the header's Export
  // dialog; the strip took its place under the canvas and is what the
  // card's height budget is measured against.
  for (const [w, h] of [[1440, 900], [1280, 900], [1100, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    const fit = await page.evaluate(() => {
      const stage = document.querySelector('.card-stage').getBoundingClientRect();
      const film = document.querySelector('.film-strip').getBoundingClientRect();
      return {
        aspect: +(stage.width / stage.height).toFixed(3),
        filmBottom: Math.round(film.bottom), vh: window.innerHeight,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        inlinePanel: !!document.querySelector('.export-panel'),
      };
    });
    ok(Math.abs(fit.aspect - 0.8) < 0.01 && fit.filmBottom <= fit.vh && !fit.overflowX
       && !fit.inlinePanel,
       `${w}x${h}: card still 4:5, the filmstrip on screen (${fit.filmBottom} of ${fit.vh}), ` +
       `no sideways scroll, no inline download row`);
  }

  // ---- and the Export dialog is the only way to a file now
  const dlgCheck = await page.evaluate(async () => {
    const dlg = document.getElementById('exportModal');
    const open0 = dlg.open;
    document.getElementById('exportBtn').click();
    await new Promise(r => setTimeout(r, 200));
    const afterOpen = dlg.open;
    const focused = document.activeElement && document.activeElement.id;
    document.getElementById('exportCancel').click();
    await new Promise(r => setTimeout(r, 200));
    return { open0, afterOpen, afterCancel: dlg.open, focused,
             name: document.getElementById('filename').placeholder };
  });
  ok(!dlgCheck.open0 && dlgCheck.afterOpen && !dlgCheck.afterCancel,
     'the Export button opens the dialog and Cancel closes it');
  ok(dlgCheck.focused === 'filename' && dlgCheck.name === 'social-card',
     `with the filename focused and defaulted -> "${dlgCheck.name}"`);

  // ---- and the date is already in the box
  // The newsroom's filename is subject-initials-YYMMDD. The date is the one
  // part of that the tool knows, so it is filled in and the caret is put in
  // FRONT of it; the writer types the rest. The expected value is computed in
  // the PAGE, from the same clock the engine read, so this cannot fail at a
  // midnight that falls between the two.
  const nameBox = await page.evaluate(async () => {
    const f = document.getElementById('filename');
    f.value = '';
    document.getElementById('exportBtn').click();
    await new Promise(r => setTimeout(r, 200));
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    return {
      v: f.value, at: f.selectionStart,
      want: `-${p2(d.getFullYear() % 100)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`,
      rule: (document.getElementById('nameRule') || {}).textContent || '',
    };
  });
  ok(nameBox.v === nameBox.want && /^-\d{6}$/.test(nameBox.v),
     `the Export dialog opens with today's date in the field -> "${nameBox.v}"`);
  ok(nameBox.at === 0,
     `and the caret in front of it, so the first keystroke does not wipe it -> ${nameBox.at}`);
  ok(/subject-yourinitials-YYMMDD/.test(nameBox.rule)
     && /Craig-Melvin-birthday-TE-261216/.test(nameBox.rule),
     `the dialog says how to name a file -> "${nameBox.rule.slice(0, 48)}..."`);

  // Typing is all the writer does, and reopening must not stack a second date.
  await page.keyboard.type('Craig-Melvin-birthday-TE');
  const typed = await page.evaluate(async () => {
    const f = document.getElementById('filename');
    const after = f.value;
    document.getElementById('exportCancel').click();
    await new Promise(r => setTimeout(r, 150));
    document.getElementById('exportBtn').click();
    await new Promise(r => setTimeout(r, 200));
    return { after, reopened: f.value };
  });
  ok(typed.after === `Craig-Melvin-birthday-TE${nameBox.want}`,
     `typing the subject and initials completes the name -> "${typed.after}"`);
  ok(typed.reopened === typed.after,
     `and reopening does not stack a second date on it -> "${typed.reopened}"`);

  // A writer who types nothing gets the date, not a file called "-261216".
  await page.evaluate(() => { document.getElementById('filename').value = ''; });
  await page.evaluate(async () => {
    document.getElementById('exportCancel').click();
    await new Promise(r => setTimeout(r, 150));
    document.getElementById('exportBtn').click();
    await new Promise(r => setTimeout(r, 200));
  });
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#downloadBtn'),
  ]);
  ok(dl.suggestedFilename() === `${nameBox.want.slice(1)}.jpg`,
     `and the date alone writes a file with no leading hyphen -> ${dl.suggestedFilename()}`);
  await page.evaluate(() => {
    const dlg = document.getElementById('exportModal');
    document.getElementById('filename').value = '';
    if (dlg.open) dlg.close();
  });

  // ---- the toolbar fits beside the card on a desktop
  // It held 840px of controls in 630px of column and had to be scrolled.
  // Pairing them two abreast in a 360px column brought it to ~483. These
  // check the result rather than the method: it fits, nothing is clipped,
  // nothing overlaps, and no control got smaller to achieve it.
  //
  // The toolbar is two stacked panels now -- the shared controls and the
  // selected style's own -- so what is counted is the groups ON SCREEN. A
  // group is hidden by its `hidden` ATTRIBUTE and by CSS, never by being
  // taken out of the DOM, so every selector here carries `:not([hidden])` on
  // the group as well as on the panel. It did not need to while every
  // shared group was shown on a headline card; Commercial Break's Colour and
  // Photo are the first that are not, and without it they counted as two
  // more groups and gave the segmented probe a button 0px tall.
  //
  // headline card still shows twelve; the quote card's own group sits in the
  // markup all along and hidden, which is why the panels are filtered here
  // rather than the whole column being queried.
  // 1366x768 is the one window the fourteenth group costs. Before the
  // supporting image was added the column was 494px of content in 506 of
  // room there -- twelve pixels of slack -- so ANY new group overflows it.
  // The group was cut to one collapsed row (43px, down from 68) and every
  // other size still shows everything at once; on this one the column
  // scrolls inside itself, which the workspace's layout rules already allow,
  // and the check below proves the last control stays reachable. Nothing is
  // clipped or overlapping at any size.
  // The three shortest windows scroll the column, which the layout rules
  // allow. BACKGROUND COLOUR cost it one window, 1440x900, and that is
  // measured rather than estimated: the toolbar went from 638px of content
  // to 667 -- one row of 26x32 swatches and its label -- against 638px of
  // room there, so a size that fitted exactly now scrolls by 29. 1366x768
  // and 1280x800 were already scrolling, at 506 and 538, and every larger
  // size still shows all sixteen groups at once. The controls were NOT
  // shrunk to buy the row back: this repository's standing rule is that room
  // comes from the layout, never from compressing what is in it, and the
  // column scrolling inside itself is what the workspace's layout rules
  // already allow. The check below proves the last control stays reachable.
  const MUST_FIT = (w, h) => !((w === 1366 && h === 768) || (w === 1280 && h === 800)
                               || (w === 1440 && h === 900));
  for (const [w, h] of [[1920, 1080], [1680, 1050], [1512, 982], [1440, 900], [1366, 768], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    const t = await page.evaluate(() => {
      const col = document.querySelector('.card-tools');
      const groups = [...col.querySelectorAll('.tool-panel:not([hidden]) .control-group:not([hidden])')];
      const clipped = groups.filter(g => g.scrollWidth > g.clientWidth + 1).length;
      // no two groups may overlap
      let overlaps = 0;
      const boxes = groups.map(g => g.getBoundingClientRect());
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps++;
        }
      }
      return { content: col.scrollHeight, visible: col.clientHeight, groups: groups.length, clipped, overlaps };
    });
    const fits = t.content <= t.visible + 1;
    ok((MUST_FIT(w, h) ? fits : true) && t.groups === 16 && !t.clipped && !t.overlaps,
       `${w}x${h}: ${t.groups} control groups, ${fits ? 'all visible at once' : 'the column scrolls'} ` +
       `(${t.content} of ${t.visible}px), none clipped, none overlapping`);
  }

  // A deliberately short window: it may scroll, but every control stays
  // reachable inside the column rather than being cut off below it.
  await page.setViewportSize({ width: 1440, height: 620 });
  await page.waitForTimeout(300);
  const short = await page.evaluate(() => {
    const col = document.querySelector('.card-tools');
    const groups = [...col.querySelectorAll('.tool-panel:not([hidden]) .control-group:not([hidden])')];
    const last = groups[groups.length - 1].getBoundingClientRect();
    const top = col.getBoundingClientRect().top;
    return { scrolls: col.scrollHeight > col.clientHeight,
             reachable: Math.round(last.bottom - top + col.scrollTop) <= col.scrollHeight + 1 };
  });
  ok(short.scrolls && short.reachable,
     'on a short window the column scrolls and the last control is still reachable, not clipped');

  // ---- compact did not become cramped
  // EACH CONTROL IS MEASURED ON THE TAB IT LIVES ON, because only one tab
  // is drawn at a time now and a control in another one has no box at all.
  // The floors themselves are unchanged: room comes from the layout, never
  // from compressing what is in it, and the single 310px column gives the
  // sliders MORE width than the 12-of-24 cells they had.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const tab = async (t) => {
    await page.click(`#toolsTabs [data-tab="${t}"]`);
    await page.waitForTimeout(200);
  };
  await tab('background');
  const bgSizes = await page.evaluate(() => ({
    slider: Math.round(Math.min(...['gradStrength', 'gradHeight']
      .map((id) => document.getElementById(id).getBoundingClientRect().width))),
  }));
  await tab('text');
  const txSizes = await page.evaluate(() => {
    const col = document.querySelector('.card-tools');
    const box = (el) => el.getBoundingClientRect();
    return {
      segH: Math.round(Math.min(...[...col.querySelectorAll('.control-group:not([hidden]) .segmented button')]
        .filter((b) => box(b).width > 0).map((b) => box(b).height))),
      swatch: Math.round(Math.min(...[...col.querySelectorAll('.ink-swatch')]
        .filter((b) => box(b).width > 0).map((b) => box(b).width))),
      font: Math.round(box(document.getElementById('fontSelect')).height),
    };
  });
  await tab('elements');
  const elSizes = await page.evaluate(() => ({
    logo: Math.round(Math.min(...[...document.querySelectorAll('.logo-pick')]
      .map((b) => b.getBoundingClientRect().height))),
  }));
  const sizes = { ...bgSizes, ...txSizes, ...elSizes };
  // The swatch floor is 24 now, up from 18, which the reference asks for.
  ok(sizes.segH >= 32 && sizes.slider >= 150 && sizes.swatch >= 24 && sizes.logo >= 20 && sizes.font >= 28,
     `controls keep their size: segmented ${sizes.segH}px tall, sliders ${sizes.slider}px wide ` +
     `(132 in the old bar, 221 now), swatches ${sizes.swatch}px, logo chips ${sizes.logo}px, font select ${sizes.font}px`);

  // ---- THE PANEL IS THREE TABS IN ONE COLUMN
  // This replaced the reference's six ROWS -- Image | Logo; Background
  // colour; Gradient with Strength over Height beside it; Font alone; Text |
  // Align | Place; Show | Eyebrow; Bubbles -- laid out on a 24-column grid.
  // That arrangement is what the redesign removed, so the section is
  // re-pointed where it stood rather than deleted: the grid's own rules stay
  // in style.css because TODAY Food is still laid out by them.
  //
  // Read from rendered geometry, as the row checks were, so this fails if
  // the panel stops producing the arrangement rather than if the CSS merely
  // changes. tests/inspector.js owns the component itself; what is kept here
  // is what this suite has always been for -- that the toolbar costs the
  // CANVAS nothing.
  const L = await page.evaluate(() => {
    const col = document.querySelector('.card-tools');
    const live = [...col.querySelectorAll('.control-group')].filter((g) => {
      const p = g.closest('.tool-panel');
      return !g.hidden && !(p && p.hidden);
    });
    const drawn = live.filter((g) => g.getBoundingClientRect().width > 0)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const r = {};
    for (const g of drawn) {
      const cls = [...g.classList].find((c) => c.startsWith('ctl-'));
      const b = g.getBoundingClientRect();
      r[cls] = { top: Math.round(b.top), left: Math.round(b.left), right: Math.round(b.right),
                 bottom: Math.round(b.bottom), w: Math.round(b.width) };
    }
    const slot = document.getElementById('toolsSlot');
    // How many boxes the column draws: the slot is still the one surface,
    // and the panels inside it must be display:contents rather than panels
    // of their own.
    const boxed = [...col.querySelectorAll('.tools-slot, .tool-panel')].filter((e) => {
      const st = getComputedStyle(e);
      return st.display !== 'contents' && st.display !== 'none' && parseFloat(st.borderTopWidth) > 0;
    }).length;
    return { r, order: drawn.map((g) => [...g.classList].find((c) => c.startsWith('ctl-'))),
             live: live.length, slotW: Math.round(slot.getBoundingClientRect().width), boxed,
             content: col.scrollHeight, visible: col.clientHeight,
             panelW: Math.round(col.getBoundingClientRect().width) };
  });
  const R = L.r;
  ok(L.live === 16, `a headline card still offers sixteen groups -> ${L.live}`);
  // ONE COLUMN: every row starts on the same left edge and no two share a
  // top. That is the whole of the layout now, where seven rows of two and
  // three used to be.
  const lefts = new Set(Object.values(R).map((b) => b.left));
  const tops = Object.values(R).map((b) => b.top);
  ok(lefts.size === 1 && new Set(tops).size === tops.length,
     `one column, one row per control -> ${lefts.size} left edge(s), ${tops.length} rows`);
  ok(L.order.join(',') === 'ctl-logo,ctl-bubbles,ctl-support,ctl-social',
     `Elements reads logo, bubbles, inset image, social comment -> ${L.order.join(',')}`);
  ok(Object.values(R).every((b) => b.w >= L.slotW - 26),
     'every row spans the column rather than sharing it');
  ok(L.boxed === 1, `one surface around the whole toolbar, not a box per panel -> ${L.boxed}`);
  ok(L.panelW >= 300 && L.panelW <= 320,
     `the panel is ${L.panelW}px, down from 360 and inside the 300-320 asked for`);
  ok(L.content <= L.visible + 1,
     `the whole panel fits without scrolling at 1440x900 (${L.content} of ${L.visible}, ` +
     `where a headline card needed 667 of 638 before)`);

  // ---- and the canvas did not pay for the room
  const cards = {};
  for (const [w, h] of [[1440, 900], [1100, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    cards[`${w}x${h}`] = await page.evaluate(() => {
      const r = document.querySelector('.card-stage').getBoundingClientRect();
      return Math.round(r.width) + 'x' + Math.round(r.height);
    });
  }
  ok(cards['1440x900'] === '504x630' && cards['1100x800'] === '424x530',
     `the card is the size it was before the toolbar was widened -> ${JSON.stringify(cards)}`);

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

  /* ---- HIGHLIGHT NEVER PAINTS OUTSIDE THE COMMERCIAL BREAK FAMILY ---- */

  // `RICH_TAG` keeps <mark> on EVERY block in the engine, and `readNode()`
  // turns it into EM_MARK flags wherever it finds it -- so a paste carrying
  // one into a TODAY headline sets those flags today. What keeps the yellow
  // off THIS card is the drawing pass's CALL SITE, `if (isCbCard())`:
  // confirmed by removing the pass's own per-block gate and watching this
  // still pass, where the Quote card's white eyebrow then painted a band.
  // Both halves are asserted here: the flags DO arrive, and not one yellow
  // pixel does.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const stray = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.innerHTML = 'A headline with <mark>marked words</mark> in it';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    const b = window.__card.layout().blocks.find((x) => x.name === 'headline');
    const flagged = !!b.flags && b.flags.some((row) => Array.from(row || [])
      .some((v) => v & 4));
    const d = document.getElementById('canvas').getContext('2d')
      .getImageData(0, 0, 1200, 1500).data;
    let yellow = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - 255) <= 6 && Math.abs(d[i + 1] - 228) <= 6
          && Math.abs(d[i + 2] - 119) <= 6) yellow++;
    }
    return { flagged, yellow };
  });
  ok(stray.flagged && stray.yellow === 0,
     `a <mark> on a TODAY card sets the flags and paints nothing ->`
     + ` flags ${stray.flagged}, ${stray.yellow} yellow pixels`);
  const strayBtn = await page.evaluate(async () => {
    const el = document.getElementById('edHeadline');
    el.focus();
    const sel = getSelection(); const r = document.createRange();
    r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
    await new Promise((x) => setTimeout(x, 160));
    const b = document.getElementById('markBtn');
    return { off: b.disabled, why: b.title };
  });
  ok(strayBtn.off && /Commercial Break/.test(strayBtn.why),
     `and the button is off, saying which gate failed -> \u201c${strayBtn.why}\u201d`);

  ok(!errs.length, 'no js errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `FAILURES: ${fails}` : 'all checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
