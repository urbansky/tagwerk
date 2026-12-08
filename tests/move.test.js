import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { S, snapshot } from '../public/js/state.js';
import { find, moveToList, undoMoveToList } from '../public/js/model.js';
import { reset, byTitle } from './helpers.js';

beforeEach(reset);
const titles = list => list.map(n => n.title);

test('Aufgabe in ein anderes Projekt an eine bestimmte Stelle, mit Rückgängig', () => {
  const [arbeit, privat] = S.projects, t = byTitle('Release vorbereiten');
  S.today = [byTitle('Changelog').id];
  const before = JSON.stringify(snapshot().projects);
  const m = moveToList(t.id, privat.id, [t.id, ...privat.items.map(n => n.id)]);
  assert.equal(m.label, 'Privat');
  assert.equal(privat.items[0], t);
  assert.deepEqual(titles(t.children), ['Changelog', 'Tag setzen']);
  assert.ok(!arbeit.items.includes(t));
  assert.equal(find(S.today[0]).p, privat, 'bleibt für heute eingeplant');
  assert.equal(undoMoveToList(m), true);
  assert.equal(JSON.stringify(snapshot().projects), before);
});

test('Aufgabe in einen Abschnitt und wieder heraus', () => {
  const server = byTitle('Server'), t = byTitle('Einkaufen'), [arbeit] = S.projects;
  assert.equal(moveToList(t.id, server.id).label, 'Arbeit › Server');
  assert.equal(server.children.at(-1), t);
  const m = moveToList(t.id, arbeit.id);
  assert.equal(m.from, server.id);
  assert.equal(arbeit.items.at(-1), t);
});

test('Abschnitt in ein anderes Projekt, aber nicht in einen Abschnitt oder eine Aufgabe', () => {
  const server = byTitle('Server'), garten = byTitle('Garten'), [, privat] = S.projects;
  assert.equal(garten.type, 'section');
  assert.equal(moveToList(server.id, garten.id), null);
  assert.equal(moveToList(server.id, byTitle('Einkaufen').id), null);
  assert.equal(moveToList(server.id, 'gibt-es-nicht'), null);
  const m = moveToList(server.id, privat.id);
  assert.equal(m.from, S.projects[0].id);
  assert.equal(privat.items.at(-1), server);
  assert.equal(server.children.length, 2);
});

test('Rückgängig ohne Ziel lässt die Aufgabe, wo sie ist', () => {
  const t = byTitle('Bericht schreiben'), [, privat] = S.projects;
  const m = moveToList(t.id, privat.id);
  S.projects.shift();
  assert.equal(undoMoveToList(m), false);
  assert.ok(privat.items.includes(t));
});
