/* The export dialog's behaviour, for every tool in the toolbox.
 *
 * What a tool DOWNLOADS is its own business and is not in here: each engine
 * keeps its own handler on `#downloadBtn`, with its own sanitising, its own
 * encoder settings and its own warnings. This file owns only the dialog
 * around it -- opening it, closing it, and the date in the field -- which
 * every tool had to repeat and which two of them already did.
 *
 * It binds by ID rather than by argument, and that is the whole trick of the
 * move: the dialog's field is `#filename` and its button is `#downloadBtn`,
 * the ids those controls carried when they sat in a panel on the page, so
 * every engine's existing `filenameInput.value` read and its
 * `downloadBtn.addEventListener` go on working with no change at all.
 *
 * Exposed as window.ExportUI; call ExportUI.wire() once the DOM is up.
 */
window.ExportUI = (() => {
  'use strict';

  // THE DATE IS ALREADY IN THE BOX. The newsroom names a file
  // subject-initials-YYMMDD, and the date is the one part of that the tool
  // knows, so it is filled in and the caret is put IN FRONT of it: the writer
  // types the subject and their initials and the date is already there.
  //
  // It is computed when the dialog OPENS and not at load, because a page left
  // open overnight would otherwise export yesterday's date. Only the tail
  // this page itself put there is ever rewritten -- characters the writer
  // typed are never touched, which is the same promise the punctuation
  // converter makes.
  let autoTail = '';

  function todayTail() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `-${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  }

  function fillDate(filenameInput) {
    const tail = todayTail();
    const v = filenameInput.value;
    if (!v) filenameInput.value = tail;
    else if (autoTail && v.endsWith(autoTail)) {
      filenameInput.value = v.slice(0, v.length - autoTail.length) + tail;
    }
    autoTail = tail;
    // The caret goes where the typing goes: in front of the date, which on an
    // untouched field is position 0. select() would have put the whole value
    // -- the date included -- in the way of the first keystroke.
    const end = filenameInput.value.length;
    const at = filenameInput.value.endsWith(tail) ? end - tail.length : end;
    filenameInput.setSelectionRange(at, at);
  }

  // `closeOnDownload` is OPT-IN and must stay that way. A tool whose download
  // handler can decline to download -- the Carousel Builder asks before
  // writing a file with copy missing from it, and returns without writing if
  // the writer says no -- has to close the dialog ITSELF, after its own
  // guard. Closing from here would take the dialog away the moment the button
  // was clicked, including on the "no" the writer just gave. The simple tools
  // download unconditionally and pass true.
  function wire(opts) {
    const closeOnDownload = !!(opts && opts.closeOnDownload);
    const exportBtn = document.getElementById('exportBtn');
    const modal = document.getElementById('exportModal');
    const cancel = document.getElementById('exportCancel');
    const filenameInput = document.getElementById('filename');
    const downloadBtn = document.getElementById('downloadBtn');
    if (!exportBtn || !modal || !filenameInput) return null;

    exportBtn.addEventListener('click', () => {
      // showModal() rather than show(): it is the one that brings the
      // backdrop, traps focus and lets Escape close it.
      if (!modal.open) modal.showModal();
      filenameInput.focus();
      fillDate(filenameInput);
    });

    if (cancel) cancel.addEventListener('click', () => modal.close());

    // Enter in the filename field means "download", not "submit a form that
    // does not exist" -- the dialog's form is method="dialog" purely so
    // Escape and the backdrop behave.
    filenameInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !downloadBtn) return;
      e.preventDefault();
      downloadBtn.click();
    });

    // A simple tool's handler lived on a panel that was always on screen, so
    // it closes nothing. This listener is attached AFTER the engine's own --
    // export-ui.js loads last -- so the file is written before the dialog goes.
    if (downloadBtn && closeOnDownload) {
      downloadBtn.addEventListener('click', () => {
        if (modal.open) modal.close();
      });
    }

    return { fillDate: () => fillDate(filenameInput), close: () => modal.close() };
  }

  let wired = false;
  function wireOnce(opts) {
    if (wired) return null;
    wired = true;
    return wire(opts);
  }

  // A tool whose own JS this move did not touch never calls in, so the dialog
  // wires ITSELF once the document is up -- and that timing is the point
  // rather than a convenience. Every engine attaches its `#downloadBtn`
  // handler while the page is parsing, so by DOMContentLoaded it is already
  // there and the close below is the LAST listener on the button: the file
  // is written, then the dialog goes.
  //
  // A page that called wire() itself -- a workspace, during parsing -- has
  // already claimed it and this does nothing.
  document.addEventListener('DOMContentLoaded', () => {
    wireOnce({ closeOnDownload: true });
  });

  return { wire: wireOnce, todayTail };
})();
