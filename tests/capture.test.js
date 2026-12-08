import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { S } from '../public/js/state.js';
import { find, insertTasks, removeAdded } from '../public/js/model.js';
import { fromText, toTasks, fromMail } from '../public/js/capture.js';
import { reset, byTitle } from './helpers.js';

beforeEach(reset);
const titles = list => list.map(t => t.title);

test('Text: erste Zeile wird Titel, der Rest Notiz', () => {
  const [t, ...more] = fromText('\r\n  Angebot   prüfen \r\nbis Freitag\r\n\r\nDanke!\r\n');
  assert.equal(more.length, 0);
  assert.equal(t.title, 'Angebot prüfen');
  assert.equal(t.note, 'bis Freitag\n\nDanke!');
  assert.deepEqual(fromText(' \n '), []);
});

test('Langer Absatz: gekürzter Titel, voller Text in der Notiz; lange Adresse bleibt ganz', () => {
  const long = 'Wort '.repeat(60).trim();
  const [t] = fromText(long + '\nZweite Zeile');
  assert.ok(t.title.length <= 122 && t.title.endsWith('Wort …'));
  assert.equal(t.note, long + '\n\nZweite Zeile');
  const url = 'https://example.com/' + 'a'.repeat(200);
  assert.deepEqual([fromText(url)[0].title, fromText(url)[0].note], [url, '']);
});

test('Liste wird zu mehreren Aufgaben mit Unteraufgaben', () => {
  const l = fromText('- Milch\n- **Brot**\n    - Vollkorn\n');
  assert.deepEqual(titles(l), ['Milch', 'Brot']);
  assert.equal(l[1].important, true);
  assert.deepEqual(titles(l[1].children), ['Vollkorn']);
  assert.deepEqual(titles(fromText('1. Eins\n2. Zwei')), ['Eins', 'Zwei']);
  assert.deepEqual(titles(fromText('  • A\n  • B')), ['A', 'B'], 'gemeinsame Einrückung macht B nicht zum Unterpunkt');
});

test('Datum am Anfang und Text mit Liste sind keine Liste', () => {
  assert.deepEqual(titles(fromText('3. Dezember: Treffen')), ['3. Dezember: Treffen']);
  assert.deepEqual(titles(fromText('1. Advent planen')), ['1. Advent planen']);
  const [t] = fromText('24. Dezember Baum\n25. Dezember Essen');
  assert.deepEqual([t.title, t.note], ['24. Dezember Baum', '25. Dezember Essen']);
  const [m] = fromText('Einkauf\n- Milch');
  assert.deepEqual([m.title, m.note], ['Einkauf', '- Milch']);
});

test('Links: Titel aus dem Linktext, sonst die Adresse', () => {
  const url = 'https://example.com/a', mail = 'message:%3Cabc@example.com%3E';
  const one = d => { const [t] = toTasks(d); return [t.title, t.note]; };
  assert.deepEqual(one({ links: [url], linkTitle: 'Artikel', text: url }), ['Artikel', url]);
  assert.deepEqual(one({ links: [url], text: url, files: ['bild.png'] }), [url, '']);
  assert.deepEqual(one({ links: [mail], text: mail }), ['Mail', mail]);
  assert.deepEqual(one({ links: [mail], text: 'Rechnung' }), ['Rechnung', mail]);
  assert.deepEqual(titles(toTasks({ links: [url, mail], text: 'A\nB' })), ['A', 'B']);
});

test('Dateien zählen nur, wenn kein Text dabei ist', () => {
  assert.deepEqual(titles(toTasks({ files: ['Vertrag.pdf', 'Plan.key'] })), ['Vertrag.pdf', 'Plan.key']);
  assert.deepEqual(titles(toTasks({ text: 'Zelle', files: ['image.png'] })), ['Zelle']);
  assert.deepEqual(toTasks({}), []);
});

test('Mail: Betreff, Absender und Link, auch kodiert und umbrochen', () => {
  const t = fromMail([
    'From: =?iso-8859-1?Q?J=F6rg?= <joerg@example.com>',
    'Subject: =?utf-8?B?R3LDvMOf?=',
    ' =?utf-8?Q?e_aus_K=C3?= =?utf-8?Q?=B6ln?=',
    'Message-ID:',
    ' <a+b(1)@example.com>',
    '', 'Subject: nicht dieser',
  ].join('\r\n'));
  assert.equal(t.title, 'Grüße aus Köln');
  assert.equal(t.note, 'Von: Jörg <joerg@example.com>\nmessage://%3Ca%2Bb%281%29%40example.com%3E');
  assert.equal(fromMail('X: y\n\n', 'Rechnung.eml').title, 'Rechnung');
});

test('Einfügen in Abschnitt, Projekt und hinter eine Aufgabe', () => {
  const server = byTitle('Server'), [arbeit] = S.projects;
  server.collapsed = arbeit.collapsed = true;
  assert.equal(insertTasks(fromText('Neu 1'), { sid: server.id }).label, 'Arbeit › Server');
  assert.equal(server.children.at(-1).title, 'Neu 1');
  assert.deepEqual([server.collapsed, arbeit.collapsed], [false, false]);
  insertTasks(fromText('Neu 2'), { pid: arbeit.id });
  assert.equal(arbeit.items.at(-1).title, 'Neu 2');
  insertTasks(fromText('Neu 3'), { after: byTitle('Changelog').id });
  assert.equal(arbeit.items[arbeit.items.indexOf(byTitle('Release vorbereiten')) + 1].title, 'Neu 3');
  insertTasks(fromText('Neu 4'), { after: byTitle('Updates einspielen').id });
  assert.equal(server.children[1].title, 'Neu 4');
});

test('Heute: Aufgabe liegt im Eingang, Rückgängig räumt alles wieder weg', () => {
  const before = S.projects.length;
  const r = insertTasks(fromText('- A\n- B\n  - B1'), { today: true });
  assert.equal(r.label, 'Eingang');
  assert.deepEqual(S.today.map(id => find(id).n.title), ['A', 'B1']);
  const again = insertTasks(fromText('C'), { sid: 'gibt-es-nicht' });
  assert.deepEqual([S.projects.length, again.created], [before + 1, null]);
  removeAdded(again); removeAdded(r);
  assert.deepEqual([S.projects.length, S.today], [before, []]);
});

test('Service Worker kennt alle Module', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../public/js/', import.meta.url))) assert.ok(sw.includes(`'js/${f}'`), `${f} fehlt in SHELL`);
});
