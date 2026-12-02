import { test } from 'node:test';
import assert from 'node:assert/strict';

/* Minimaler Ersatz für Fenster-Ereignisse und IndexedDB, damit store.js in Node läuft */
const handlers = {};
const on = (t, fn) => (handlers[t] ||= []).push(fn);
const fire = t => (handlers[t] || []).forEach(fn => fn());
globalThis.addEventListener = on;
globalThis.document = { visibilityState: 'visible', addEventListener: on };

const kv = new Map();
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

const { S } = await import('../public/js/state.js');
const store = await import('../public/js/store.js');
const settle = () => new Promise(r => setTimeout(r, 0));

test('Beim Start verdecktes Fenster überschreibt den gespeicherten Stand nicht mit dem leeren Startzustand', async () => {
  // So gingen am 2.12. Daten verloren: Fenster wurde vor dem Laden verdeckt → leerer Zustand gespeichert
  kv.set('state', { schema: 2, savedAt: 1, data: { projects: [{ id: 'p1', name: 'Arbeit', items: [] }], today: [], leftovers: [], history: [], planned: false, day: null, prompted: null } });
  document.visibilityState = 'hidden'; fire('visibilitychange'); fire('pagehide');
  await settle();
  assert.equal(kv.get('state').savedAt, 1, 'gespeicherter Stand bleibt unangetastet');

  assert.equal(await store.load(), true);
  assert.equal(S.projects[0].name, 'Arbeit');

  S.projects[0].name = 'Arbeit (neu)';                      // nach dem Laden wird wie gewohnt gespeichert
  await store.flush();
  assert.equal(kv.get('state').data.projects[0].name, 'Arbeit (neu)');
});
