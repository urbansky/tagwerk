import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nfs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kv, desktopFs } from './fakes.js';
import { S } from '../public/js/state.js';
import * as store from '../public/js/store.js';
import { useBackend, init, sync, fs } from '../public/js/filesync.js';
import { dirHandle } from '../public/js/desktopfs.js';

const at = (h, m) => new Date(2026, 11, 2, h, m).getTime();
const rec = (savedAt, name) => ({ schema: 2, savedAt, data: { projects: [{ id: 'p1', name, items: [] }], today: [], leftovers: [], history: [], planned: false, day: '2026-12-02', prompted: null } });
const fileText = r => JSON.stringify({ app: 'tagwerk', schema: 2, savedAt: r.savedAt, data: r.data }, null, 2);

test('Sicherungen: vor dem Überschreiben, beim ersten Mal nach dem Start, dann höchstens alle 20 Minuten, ohne Dubletten', async () => {
  const dir = join(await nfs.mkdtemp(join(tmpdir(), 'tagwerk-')), 'Tagwerk');
  await nfs.mkdir(dir, { recursive: true });
  const realNow = Date.now; let now = at(10, 0); Date.now = () => now;
  try {
    const start = rec(at(9, 30), 'A');                     // Datei und Browser stimmen überein
    await nfs.writeFile(join(dir, 'tagwerk.json'), fileText(start));
    kv.set('state', start); kv.set('sync', { lastSynced: start.savedAt });
    await store.load();
    useBackend({ handle: p => dirHandle(desktopFs, p), load: async () => dir, granted: async () => true, request: async () => true, ask: async () => null, save: async () => {} });
    await init();
    assert.equal(fs.state, 'ok');

    const backups = async () => (await nfs.readdir(join(dir, 'backups'))).sort();
    const edit = async (minute, name) => { now = at(10, minute); S.projects[0].name = name; await store.flush(); await sync(); };

    await edit(0, 'B');
    assert.deepEqual(await backups(), ['tagwerk-2026-12-02-0930.json'], 'erstes Schreiben nach dem Start sichert den Stand davor');
    assert.equal(JSON.parse(await nfs.readFile(join(dir, 'backups/tagwerk-2026-12-02-0930.json'), 'utf8')).data.projects[0].name, 'A');

    await edit(5, 'C');
    assert.deepEqual(await backups(), ['tagwerk-2026-12-02-0930.json'], 'keine 20 Minuten später: keine neue Sicherung');

    await edit(25, 'D');
    assert.deepEqual(await backups(), ['tagwerk-2026-12-02-0930.json', 'tagwerk-2026-12-02-1005.json'], 'nach 20 Minuten: Stand von 10:05 gesichert');
    assert.equal(fs.backups, 2);

    // Liegt der aktuelle Stand schon als neueste Sicherung vor, wird er nicht noch einmal gesichert
    await nfs.copyFile(join(dir, 'tagwerk.json'), join(dir, 'backups/tagwerk-2026-12-02-1026.json'));
    await edit(50, 'E');
    assert.deepEqual(await backups(), ['tagwerk-2026-12-02-0930.json', 'tagwerk-2026-12-02-1005.json', 'tagwerk-2026-12-02-1026.json']);
  } finally { Date.now = realNow; }
});
