import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, backupName, backupDue, latestBackup, backupsToDelete, summarize } from '../public/js/syncrules.js';

const rec = (savedAt, n = 1) => ({ savedAt, data: { projects: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, items: [{ type: 'task', done: false, children: [] }] })) } });

test('Keine Datei → Browser schreibt', () => {
  assert.equal(decide(rec(1), null, null), 'write');
});

test('Noch nichts im Browser → Datei wird übernommen', () => {
  assert.equal(decide(null, rec(5), null), 'read');
  assert.equal(decide(rec(1, 0), rec(5), null), 'read', 'leerer Browser, neu gewählter Ordner');
});

test('Gleicher Stand', () => {
  assert.equal(decide(rec(5), rec(5), 3), 'same');
});

test('Nur die Datei hat sich geändert (z. B. iCloud) → lesen', () => {
  assert.equal(decide(rec(5), rec(9), 5), 'read');
});

test('Nur der Browser hat sich geändert → schreiben', () => {
  assert.equal(decide(rec(9), rec(5), 5), 'write');
});

test('Beide geändert → Konflikt', () => {
  assert.equal(decide(rec(9), rec(8), 5), 'conflict');
  assert.equal(decide(rec(9), rec(8), null), 'conflict', 'neuer Ordner mit anderem Stand');
});

test('Geleerter Browser: weder still überschreiben noch alte Daten zurückholen → fragen', () => {
  // So gingen am 2.12. Daten verloren: leerer Startzustand galt als Änderung und überschrieb die volle Datei
  assert.equal(decide(rec(9, 0), rec(5), 5), 'conflict');
});

test('Leerer, unveränderter Browser übernimmt eine geänderte Datei', () => {
  assert.equal(decide(rec(5, 0), rec(9), 5), 'read');
});

test('Leerer Stand darf eine leere Datei ersetzen', () => {
  assert.equal(decide(rec(9, 0), rec(5, 0), 5), 'write');
});

test('Datei ohne Zeitstempel gilt als geändert', () => {
  assert.equal(decide(rec(5), { data: { projects: [] } }, 5), 'read');
});

test('Sicherungsname nach Speicherzeit des Stands', () => {
  assert.equal(backupName(new Date(2026, 11, 2, 9, 5, 12).getTime()), 'tagwerk-2026-12-02-0905.json');
});

test('Sicherung fällig: beim ersten Schreiben nach dem Start, danach alle 20 Minuten', () => {
  assert.equal(backupDue(null, 1000), true);
  assert.equal(backupDue(0, 19 * 60e3), false);
  assert.equal(backupDue(0, 20 * 60e3), true);
});

test('Neueste Sicherung – auch neben Dateien im alten Tagesformat', () => {
  assert.equal(latestBackup(['tagwerk-2026-12-01.json', 'tagwerk-2026-12-01-2210.json', 'tagwerk-2026-12-02.json', 'konflikt-x.json']), 'tagwerk-2026-12-02.json');
  assert.equal(latestBackup(['notiz.txt']), null);
});

test('Sicherungen aufräumen: 24 Stunden alles, davor die letzte pro Tag, fremde Dateien bleiben', () => {
  const names = [
    'tagwerk-2026-12-02-1005.json', 'tagwerk-2026-12-02-0930.json', 'tagwerk-2026-12-02-0600.json',
    'tagwerk-2026-12-01-2210.json', 'tagwerk-2026-12-01-1800.json', 'tagwerk-2026-12-01-1200.json', 'tagwerk-2026-12-01-0800.json',
    'tagwerk-2026-11-30-2300.json', 'tagwerk-2026-11-30-1000.json', 'tagwerk-2026-11-29.json',
    'konflikt-x.json', 'vor-dem-leeren-x.json', 'gerettet-x.json', 'notiz.txt',
  ];
  assert.deepEqual(backupsToDelete(names), ['tagwerk-2026-12-01-0800.json', 'tagwerk-2026-11-30-1000.json']);
  assert.deepEqual(backupsToDelete(names, { days: 2 }),
    ['tagwerk-2026-12-01-0800.json', 'tagwerk-2026-11-30-2300.json', 'tagwerk-2026-11-30-1000.json', 'tagwerk-2026-11-29.json']);
});

test('Nach langer Pause bleiben die alten Tage erhalten', () => {
  assert.deepEqual(backupsToDelete(['tagwerk-2026-01-01.json', 'tagwerk-2026-06-01-1200.json']), []);
});

test('Zusammenfassung zählt offene Aufgaben inkl. Abschnitte', () => {
  const r = { savedAt: 7, data: { projects: [{ items: [
    { type: 'task', done: false, children: [{ done: false }, { done: true }] },
    { type: 'section', children: [{ type: 'task', done: true, children: [] }, { type: 'task', done: false, children: [] }] }
  ] }] } };
  assert.deepEqual(summarize(r), { projects: 1, open: 3, savedAt: 7 });
});
