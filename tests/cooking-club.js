// The Cooking Club workspace: the Carousel Builder's rail, driving a
// different engine, with duplicate and reorder switched on.
//
// Two things are being checked at once. That Cooking Club behaves like the
// workspace the team already knows -- provisional cards, commit on the first
// edit, select, delete, undo -- and that the controls it adds are ITS
// controls: the last check loads the Builder and proves its rail has
// neither.
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8000';
const URL = `${BASE}/social-templates/food/index.html`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fails++; };

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('JS: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CON: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__food && window.__food.ready() && window.__carousel,
                             { timeout: 20000 });
  await page.waitForTimeout(500);

  const C = () => page.evaluate(() => ({
    count: window.__carousel.count(),
    current: window.__carousel.current(),
    temp: window.__carousel.isTemp(),
    tempStyle: window.__carousel.tempStyle(),
    styles: window.__carousel.cards().map((c) => c.style),
    ids: window.__carousel.cards().map((c) => c.id),
    live: window.__food.cardStyle(),
  }));
  const run = async (fn, ...a) => {
    await page.evaluate(({ fn, a }) => window.__carousel[fn](...a), { fn, a });
    await page.waitForTimeout(320);
  };

  /* ---- it opens the way the Builder does ---- */

  let s = await C();
  ok(s.count === 0 && s.temp && s.tempStyle === 'headline',
     `the workspace opens on a provisional headline card, not one nobody asked for -> `
     + `${s.count} committed, provisional ${s.tempStyle}`);

  const bar = await page.evaluate(() => [...document.querySelectorAll('#styleBar button')]
    .map((b) => b.textContent));
  ok(bar.join(',') === 'Headline,Recipe,Cover',
     `the style bar offers the three Cooking Club layouts -> ${bar.join(', ')}`);

  await run('setStyle', 'recipe');
  s = await C();
  ok(s.count === 0 && s.temp && s.tempStyle === 'recipe' && s.live === 'recipe',
     'a style button previews rather than adds: still nothing committed');
  const panels = await page.evaluate(() => ({
    recipe: !document.getElementById('panelRecipe').hidden,
    headline: !document.getElementById('panelHeadline').hidden,
    title: document.getElementById('toolsTitle').textContent,
  }));
  ok(panels.recipe && !panels.headline && /Recipe/.test(panels.title),
     `and the toolbar follows it -> "${panels.title}"`);

  // the first edit commits, exactly as in the Builder
  await page.fill('#titleInput', 'Pumpkin ingredients');
  await page.waitForTimeout(500);
  s = await C();
  ok(s.count === 1 && !s.temp && s.styles[0] === 'recipe',
     `the first edit keeps the card -> ${s.count} committed`);

  /* ---- a project of both kinds ---- */

  await run('addCard', 'headline');
  await page.evaluate(() => window.__food.setHeadline('A Headline Card In The Same Project'));
  await page.waitForTimeout(350);
  s = await C();
  ok(s.count === 2 && s.styles.join(',') === 'recipe,headline',
     `Headline and Recipe cards live in one project -> ${s.styles.join(' + ')}`);

  await run('select', 0);
  const back = await page.evaluate(() => ({
    style: window.__food.cardStyle(),
    title: document.getElementById('titleInput').value,
  }));
  ok(back.style === 'recipe' && back.title === 'Pumpkin ingredients',
     `and each keeps its own content through the switching -> card 1 is still `
     + `"${back.title}"`);
  await run('select', 1);
  const two = await page.evaluate(() => ({ style: window.__food.cardStyle(),
                                           head: window.__food.headline() }));
  ok(two.style === 'headline' && /Same Project/.test(two.head),
     `as does card 2 -> "${two.head.slice(0, 34)}…"`);

  /* ---- duplicate ---- */

  await run('select', 0);
  const dupId = (await C()).ids[0];
  await run('duplicateCard', dupId);
  s = await C();
  ok(s.count === 3 && s.styles.join(',') === 'recipe,recipe,headline',
     `duplicate inserts the copy straight after its original -> ${s.styles.join(' + ')}`);
  ok(s.current === 1, `and selects it -> card ${s.current + 1}`);
  const copy = await page.evaluate(() => document.getElementById('titleInput').value);
  ok(copy === 'Pumpkin ingredients', `carrying its content -> "${copy}"`);

  // and the two are independent
  await page.fill('#titleInput', 'Changed on the copy');
  await page.waitForTimeout(400);
  await run('select', 0);
  const orig = await page.evaluate(() => document.getElementById('titleInput').value);
  ok(orig === 'Pumpkin ingredients',
     `editing the copy leaves the original alone -> "${orig}"`);

  /* ---- reorder ---- */

  let ids = (await C()).ids.slice();
  await run('moveCard', ids[2], -1);
  s = await C();
  ok(s.ids.join(',') === [ids[0], ids[2], ids[1]].join(','),
     `reorder moves a card up the rail -> ${s.styles.join(' + ')}`);
  await run('moveCard', ids[2], 1);
  s = await C();
  ok(s.ids.join(',') === ids.join(','), 'and back down again');

  // the selection follows the card, not the slot
  await run('select', 0);
  const selId = (await C()).ids[0];
  await run('moveCard', selId, 1);
  s = await C();
  ok(s.ids[1] === selId && s.current === 1,
     `a selected card stays selected when it moves -> now card ${s.current + 1}`);
  await run('moveCard', selId, -1);

  /* ---- delete and undo, as the Builder does them ---- */

  ids = (await C()).ids.slice();
  await run('deleteCard', ids[1]);
  s = await C();
  ok(s.count === 2 && !s.ids.includes(ids[1]),
     `delete takes the card the button carried -> ${s.count} left`);
  await run('undo');
  s = await C();
  ok(s.count === 3 && s.ids.join(',') === ids.join(','),
     'and undo puts it back where it was');

  /* ---- thumbnails and export ---- */

  const thumbs = await page.evaluate(() => window.__carousel.cards().map((c) => c.hasThumb));
  ok(thumbs.every(Boolean), `every card in the rail has its own frame -> ${thumbs.length} of them`);
  const slots = await page.evaluate(() => document.querySelectorAll('.card-slot').length);
  ok(slots === 3, `and the rail draws one slot each -> ${slots}`);

  const ops = await page.evaluate(() => ({
    dup: document.querySelectorAll('.card-dup').length,
    up: document.querySelectorAll('.card-up').length,
    down: document.querySelectorAll('.card-down').length,
    del: document.querySelectorAll('.card-del').length,
  }));
  ok(ops.dup === 3 && ops.up === 3 && ops.down === 3 && ops.del === 3,
     `the extra controls are on every slot here -> ${JSON.stringify(ops)}`);
  const ends = await page.evaluate(() => ({
    firstUp: document.querySelectorAll('.card-up')[0].disabled,
    lastDown: [...document.querySelectorAll('.card-down')].pop().disabled,
  }));
  ok(ends.firstUp && ends.lastDown,
     'with the ends of the rail disabled rather than silently doing nothing');

  const exported = await page.evaluate(() => window.__food.exportURL().length > 20000);
  ok(exported, 'the live card still exports');

  ok(errs.length === 0, 'no js errors' + (errs.length ? ': ' + errs.join(' | ') : ''));

  /* ---- and the Carousel Builder is untouched ---- */

  const other = await ctx.newPage();
  const otherErrs = [];
  other.on('pageerror', (e) => otherErrs.push('JS: ' + e.message));
  await other.goto(`${BASE}/social-templates/social-card/index.html`, { waitUntil: 'networkidle' });
  await other.waitForFunction(() => window.__card && window.__carousel, { timeout: 20000 });
  await other.evaluate(() => window.__carousel.addCard());
  await other.waitForTimeout(400);
  const builder = await other.evaluate(() => ({
    slots: document.querySelectorAll('.card-slot').length,
    dup: document.querySelectorAll('.card-dup').length,
    up: document.querySelectorAll('.card-up').length,
    ops: document.querySelectorAll('.card-ops').length,
    del: document.querySelectorAll('.card-del').length,
    feats: window.__carousel.features(),
    styles: [...document.querySelectorAll('#styleBar button')].map((b) => b.textContent).join(','),
  }));
  ok(builder.dup === 0 && builder.up === 0 && builder.ops === 0,
     `the Carousel Builder's rail has neither control, on the same shared component -> `
     + `${builder.ops} op bars on ${builder.slots} slots`);
  ok(builder.del === builder.slots && builder.slots > 0,
     `while its trash is where it always was -> ${builder.del} on ${builder.slots}`);
  ok(builder.feats.duplicate === false && builder.feats.reorder === false,
     'because it does not ask for them');
  ok(builder.styles === 'Headline,Quote,Text,Meme',
     `and its styles are the Builder's own -> ${builder.styles}`);
  ok(otherErrs.length === 0, 'no js errors there either'
     + (otherErrs.length ? ': ' + otherErrs.join(' | ') : ''));

  /* ---- the Artkit shell, on BOTH workspaces ----
     The redesign is shared, so the thing worth checking is that it reached
     both: one header, one Export dialog, the card types on the left and
     the filmstrip under the canvas, with no inline download row left on
     either page. */
  for (const [name, p] of [['Cooking Club', page], ['Carousel Builder', other]]) {
    const shell = await p.evaluate(async () => {
      const q = (s) => document.querySelector(s);
      const dlg = document.getElementById('exportModal');
      const before = dlg.open;
      document.getElementById('exportBtn').click();
      await new Promise((r) => setTimeout(r, 200));
      const opened = dlg.open;
      document.getElementById('exportCancel').click();
      await new Promise((r) => setTimeout(r, 200));
      const typesBox = q('.rail-col .style-bar');
      const filmBox = q('.canvas-col .film-strip');
      // The export dialog is the same dialog on both workspaces, so the
      // prefilled date is checked on both: the field holds today's YYMMDD
      // with the caret in front of it, and the rule is on screen.
      const f = document.getElementById('filename');
      const d = new Date();
      const p2 = (n) => String(n).padStart(2, '0');
      return {
        // The lockup is one supplied image now, so the name is its alt text
        // rather than a word set beside the mark.
        header: !!q('.app-header-inner'),
        dateIn: f.value, dateWant: `-${p2(d.getFullYear() % 100)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`,
        caretAt: f.selectionStart,
        rule: (document.getElementById('nameRule') || {}).textContent || '',
        name: q('.app-logo') ? q('.app-logo').alt : null,
        lockupLoaded: !!(q('.app-logo') && q('.app-logo').complete && q('.app-logo').naturalWidth > 0),
        before, opened, closed: !dlg.open,
        inlinePanel: !!q('.export-panel'),
        typesLeft: !!typesBox, filmUnderCanvas: !!filmBox,
        // and the strip really is below the card, not beside it
        belowCard: filmBox && q('#canvas')
          ? filmBox.getBoundingClientRect().top >= q('#canvas').getBoundingClientRect().bottom - 1
          : false,
      };
    });
    ok(shell.header && shell.name === 'TODAY Artkit' && shell.lockupLoaded,
       `${name}: the Artkit header, carrying the supplied lockup`);
    ok(!shell.before && shell.opened && shell.closed && !shell.inlinePanel,
       'Export opens a dialog and closes it, with no inline download row left under the canvas');
    ok(shell.typesLeft && shell.filmUnderCanvas && shell.belowCard,
       'card types on the left, the filmstrip under the card');
    ok(shell.dateIn === shell.dateWant && shell.caretAt === 0
       && /subject-yourinitials-YYMMDD/.test(shell.rule),
       `${name}: Export opens with today's date in the file name and the caret `
       + `in front of it -> "${shell.dateIn}"`);
  }

  console.log(fails ? `\nFAILURES: ${fails}` : '\nall checks passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
