import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kv, fire, settle } from './fakes.js';
import { S } from '../public/js/state.js';
import * as store from '../public/js/store.js';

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
