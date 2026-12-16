/* The workspace's memory.
 *
 * A carousel used to live entirely in the tab that was showing it: close the
 * browser and every card went with it. This keeps the series where the writer
 * left it, on this computer, in this browser.
 *
 * INDEXEDDB RATHER THAN localStorage, and that is a measurement rather than a
 * preference. localStorage holds about 5MB of TEXT, and a photograph has to be
 * base64'd to go in it, which inflates it by a third -- one 4MB phone picture
 * is already over the limit before any card is saved. IndexedDB takes a Blob
 * as bytes, with a quota that is a slice of the free disk.
 *
 * THE PICTURES ARE STORED AS THEIR OWN FILE'S BYTES wherever those bytes are
 * still to hand: the engines keep the uploaded File on the decoded image (see
 * `rememberSource` below), so a restored card re-decodes exactly what the
 * writer chose. Where there is no file -- a card built from a data URL, a
 * bubble's thumbnail canvas -- the decoded bitmap is re-encoded as PNG, which
 * is LOSSLESS, so the pixels are safe either way; the original is preferred
 * because a photograph as PNG is several times the size of its own JPEG.
 *
 * Exposed as window.CardStore.
 */
window.CardStore = (() => {
  'use strict';

  const DB_NAME = 'today-artkit';
  const DB_VERSION = 1;
  const SERIES = 'series';   // one record per workspace
  const BLOBS = 'blobs';     // content-addressed, shared between cards
  // Stored records carry their own version. A later shape can migrate rather
  // than crash, and an UNKNOWN one is discarded rather than half-restored:
  // half a card is worse than a blank workspace, because the writer cannot
  // tell what is missing.
  const RECORD_VERSION = 1;

  const MARK = '__blob';     // what an image becomes in a stored record

  /* ---------- the database ---------- */

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((res) => {
      let req;
      // Private windows, blocked site data and the odd locked-down browser all
      // throw here rather than returning anything. Nothing below may reject:
      // the workspace has to open and work whatever storage does.
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { res(null); return; }
      if (!req) { res(null); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SERIES)) db.createObjectStore(SERIES);
        if (!db.objectStoreNames.contains(BLOBS)) db.createObjectStore(BLOBS);
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
      req.onblocked = () => res(null);
    });
    return dbPromise;
  }

  // A TRANSACTION CLOSES THE MOMENT IT YIELDS on anything that is not one of
  // its own requests, so `fn` issues every request SYNCHRONOUSLY and returns
  // whatever it wants carried out. Awaiting a blob's bytes, hashing, or
  // decoding an image inside here would end the transaction underneath the
  // next request -- so all of that happens before or after, never during.
  function tx(db, names, mode, fn) {
    return new Promise((res, rej) => {
      let t;
      try { t = db.transaction(names, mode); } catch (e) { rej(e); return; }
      let out;
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
      try { out = fn(t); } catch (e) { try { t.abort(); } catch (e2) { /* noop */ } rej(e); }
    });
  }

  // Each request as a promise, resolved from its own success event. They are
  // all issued up front and gathered afterwards, which keeps the transaction
  // alive for the whole batch.
  const req = (r) => new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

  /* ---------- images in, images out ---------- */

  const isEl = (v, name) => typeof window[name] === 'function' && v instanceof window[name];
  const isImage = (v) => !!v && typeof v === 'object'
    && (isEl(v, 'HTMLImageElement') || isEl(v, 'HTMLCanvasElement') || isEl(v, 'ImageBitmap'));

  // The engines call this at every point a file becomes an image, so the bytes
  // ride on the image itself. Nothing else has to carry them: a record that
  // holds the image holds its source for free, which is what keeps `getState()`
  // and every field that reaches it unchanged.
  function rememberSource(img, file) {
    try { img.__srcFile = file; } catch (e) { /* a frozen object: fall back to PNG */ }
    return img;
  }

  // Bytes for an image, preferring the file it arrived as.
  function bytesOf(img) {
    if (img.__srcFile instanceof Blob) return Promise.resolve(img.__srcFile);
    return new Promise((res) => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) { res(null); return; }
        let c = img;
        if (!isEl(img, 'HTMLCanvasElement')) {
          c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0);
        }
        // PNG, not JPEG: this path exists for pictures with no file of their
        // own, and a lossy re-encode would change what the card exports.
        c.toBlob((b) => res(b), 'image/png');
      } catch (e) { res(null); }
    });
  }

  // Content addressing, so the same photograph on six cards is stored once and
  // a card that is deleted cannot take a picture another card is still using.
  // The key is cached on the image: hashing a 4MB file on every debounced save
  // would be the one expensive thing in this file.
  async function keyOf(img) {
    if (img.__blobKey && img.__blobBytes) return { key: img.__blobKey, blob: img.__blobBytes };
    const blob = await bytesOf(img);
    if (!blob) return null;
    let key;
    try {
      const buf = await blob.arrayBuffer();
      const d = await crypto.subtle.digest('SHA-256', buf);
      key = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      // No subtle crypto (an insecure origin): size and type still separate
      // the pictures on one card, and a collision costs a wrong photograph
      // rather than a broken workspace.
      key = `s${blob.size}-${blob.type}`;
    }
    try { img.__blobKey = key; img.__blobBytes = blob; } catch (e) { /* noop */ }
    return { key, blob };
  }

  // Walk a state object and replace every live image with its marker. The
  // alternative -- naming the fields that hold pictures -- is a list that goes
  // stale the moment a card gains another one, which is the mistake this
  // repository has already made twice and written down both times.
  async function freeze(value, found) {
    if (isImage(value)) {
      const k = await keyOf(value);
      if (!k) return null;
      found.set(k.key, k.blob);
      return { [MARK]: k.key };
    }
    if (Array.isArray(value)) {
      const out = [];
      for (const v of value) out.push(await freeze(v, found));
      return out;
    }
    if (value && typeof value === 'object') {
      // Anything exotic that is not a picture -- a Map, a node, a function --
      // is not part of a card document and is dropped rather than guessed at.
      if (value.constructor && value.constructor !== Object) return null;
      const out = {};
      for (const k of Object.keys(value)) out[k] = await freeze(value[k], found);
      return out;
    }
    return value === undefined ? null : value;
  }

  function decode(blob) {
    return new Promise((res) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); rememberSource(img, blob); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }

  async function thaw(value, blobs, cache) {
    if (value && typeof value === 'object' && typeof value[MARK] === 'string') {
      const key = value[MARK];
      if (cache.has(key)) return cache.get(key);
      const blob = blobs.get(key);
      const img = blob ? await decode(blob) : null;
      if (img) { try { img.__blobKey = key; img.__blobBytes = blob; } catch (e) { /* noop */ } }
      cache.set(key, img);
      return img;
    }
    if (Array.isArray(value)) {
      const out = [];
      for (const v of value) out.push(await thaw(v, blobs, cache));
      return out;
    }
    if (value && typeof value === 'object') {
      const out = {};
      for (const k of Object.keys(value)) out[k] = await thaw(value[k], blobs, cache);
      return out;
    }
    return value;
  }

  /* ---------- one workspace's drawer ---------- */

  function open(name) {
    // The last record WRITTEN, so a save that would change nothing is skipped.
    // A thumbnail refresh fires on renders that are not edits -- a font
    // landing, a resize -- and rewriting the series for those would be the
    // only wasteful thing here.
    let lastWritten = null;
    let busy = null;          // saves are serialised; the newest wins
    let queued = null;
    let broken = false;       // a store that has failed once is left alone

    async function write(cards, current) {
      const db = await openDB();
      if (!db) return false;
      const found = new Map();
      const out = [];
      for (const c of cards) {
        out.push({ id: c.id, style: c.style, state: await freeze(c.state, found) });
      }
      // The name rides INSIDE the record as well as being its key, because a
      // sweep reads the values and has to know whose they are.
      const record = { v: RECORD_VERSION, name, saved: Date.now(), current, cards: out };
      // The comparison deliberately leaves the blobs out: their keys are in
      // the record, and two runs of the same bytes have the same key.
      const sig = JSON.stringify(record.cards) + '|' + current;
      if (sig === lastWritten) return true;

      await tx(db, [SERIES, BLOBS], 'readwrite', (t) => {
        const blobs = t.objectStore(BLOBS);
        found.forEach((blob, key) => { blobs.put(blob, key); });
        t.objectStore(SERIES).put(record, name);
      });
      // Sweep AFTER the record is safely written, and only this workspace's
      // orphans: a key the other workspace still references must survive, so
      // the sweep reads both records rather than assuming it owns the store.
      await sweep(db, found);
      lastWritten = sig;
      return true;
    }

    // Orphan blobs, swept in two passes rather than one: read what is still
    // referenced, THEN delete. The other workspace's record is read too --
    // the two share one blob store, so a picture Cooking Club is still using
    // must survive the Builder's sweep.
    async function sweep(db, keep) {
      try {
        const records = await tx(db, [SERIES], 'readonly', (t) => {
          const s = t.objectStore(SERIES);
          return req(s.getAll());
        });
        const live = new Set(keep.keys());
        (records || []).forEach((rec) => {
          // This workspace's own record is the one being replaced; its keys
          // come from `keep`, which is what has just been written.
          if (rec && rec.name !== name) collectKeys(rec.cards, live);
        });
        await tx(db, [BLOBS], 'readwrite', (t) => {
          const blobs = t.objectStore(BLOBS);
          return req(blobs.getAllKeys()).then((have) => {
            have.forEach((k) => { if (!live.has(k)) blobs.delete(k); });
          });
        });
      } catch (e) { /* a sweep that fails costs disk, not work */ }
    }

    function collectKeys(value, into) {
      if (!value || typeof value !== 'object') return;
      if (typeof value[MARK] === 'string') { into.add(value[MARK]); return; }
      Object.keys(value).forEach((k) => collectKeys(value[k], into));
    }

    return {
      // Never rejects. A workspace that cannot save must still be a workspace.
      save(cards, current) {
        if (broken) return Promise.resolve(false);
        queued = { cards, current };
        if (busy) return busy;
        busy = (async () => {
          try {
            while (queued) {
              const job = queued; queued = null;
              await write(job.cards, job.current);
            }
            return true;
          } catch (e) {
            // Out of quota is the one failure a writer can act on, so it is
            // reported upward rather than swallowed; everything else is left
            // to the console.
            broken = e && e.name === 'QuotaExceededError';
            return false;
          } finally { busy = null; }
        })();
        return busy;
      },

      async load() {
        try {
          const db = await openDB();
          if (!db) return null;
          const record = await tx(db, [SERIES], 'readonly',
            (t) => req(t.objectStore(SERIES).get(name)));
          // An unknown version is discarded whole. Half a restored card is
          // worse than a blank workspace: the writer cannot see what is gone.
          if (!record || record.v !== RECORD_VERSION) return null;
          if (!Array.isArray(record.cards) || !record.cards.length) return null;

          const keys = new Set();
          collectKeys(record.cards, keys);
          const blobs = new Map();
          if (keys.size) {
            // Every get issued up front, gathered after: see the note on tx().
            const wanted = [...keys];
            const got = await tx(db, [BLOBS], 'readonly', (t) => {
              const s = t.objectStore(BLOBS);
              return Promise.all(wanted.map((k) => req(s.get(k))));
            });
            wanted.forEach((k, i) => { if (got[i]) blobs.set(k, got[i]); });
          }
          const cache = new Map();
          const cards = [];
          for (const c of record.cards) {
            cards.push({ id: c.id, style: c.style, state: await thaw(c.state, blobs, cache) });
          }
          return { cards, current: record.current };
        } catch (e) { return null; }
      },

      async clear() {
        lastWritten = null;
        broken = false;
        try {
          const db = await openDB();
          if (!db) return false;
          await tx(db, [SERIES], 'readwrite', (t) => { t.objectStore(SERIES).delete(name); });
          await sweep(db, new Map());
          return true;
        } catch (e) { return false; }
      },
    };
  }

  // Whether this browser offers the store at all, answered without opening it,
  // so a page can decide what to show before anything is read.
  function supported() {
    try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; }
  }

  return { open, supported, rememberSource, isImage };
})();
