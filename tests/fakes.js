/* Nachbauten für Tests in Node: Fenster-Ereignisse, IndexedDB und das fs-Modul von claude.use("desktop").
   Vor store.js / filesync.js importieren – die lesen die Globals schon beim Laden. */
import * as nfs from 'node:fs/promises';

const handlers = {};
const on = (t, fn) => (handlers[t] ||= []).push(fn);
/** Löst ein Fenster- oder Dokument-Ereignis aus */
export const fire = t => (handlers[t] || []).forEach(fn => fn());
globalThis.window = globalThis;
globalThis.addEventListener = on;
globalThis.document = { visibilityState: 'visible', addEventListener: on };

/** Inhalt der IndexedDB (Schlüssel → Wert) */
export const kv = new Map();
const request = fn => { const r = {}; queueMicrotask(() => { r.result = fn(); r.onsuccess?.(); }); return r; };
const db = {
  transaction(){
    const tx = { objectStore: () => ({
      get: k => request(() => structuredClone(kv.get(k))),
      put(v, k){ kv.set(k, structuredClone(v)); queueMicrotask(() => tx.oncomplete?.()); },
    }) };
    return tx;
  },
};
globalThis.indexedDB = { open: () => request(() => db) };

// fs-Modul der Desktop-API mit Node – Fehler wie dort als „CODE: …“
const wrap = fn => async (...a) => { try { return await fn(...a); } catch (e) { throw new Error(`${e.code}: ${e.message}`); } };
export const desktopFs = {
  readFile: wrap((p, enc) => nfs.readFile(p, enc)),
  writeFile: wrap((p, d, enc) => nfs.writeFile(p, d, enc)),
  readdir: wrap(async p => (await nfs.readdir(p, { withFileTypes: true })).map(e => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymbolicLink: e.isSymbolicLink() }))),
  stat: wrap(async p => { const s = await nfs.stat(p); return { size: s.size, mtimeMs: s.mtimeMs, isFile: s.isFile(), isDirectory: s.isDirectory() }; }),
  exists: async p => nfs.access(p).then(() => true, () => false),
  mkdir: wrap((p, o) => nfs.mkdir(p, o)),
  rm: wrap((p, o) => nfs.rm(p, o)),
  rename: wrap((a, b) => nfs.rename(a, b)),
};

export const settle = () => new Promise(r => setTimeout(r, 0));
