import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nfs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dirHandle } from '../public/js/desktopfs.js';

// Nachbau des fs-Moduls von claude.use("desktop") mit Node – Fehler wie dort als „CODE: …“
const wrap = fn => async (...a) => { try { return await fn(...a); } catch (e) { throw new Error(`${e.code}: ${e.message}`); } };
const api = {
  readFile: wrap((p, enc) => nfs.readFile(p, enc)),
  writeFile: wrap((p, d, enc) => nfs.writeFile(p, d, enc)),
  readdir: wrap(async p => (await nfs.readdir(p, { withFileTypes: true })).map(e => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymbolicLink: e.isSymbolicLink() }))),
  stat: wrap(async p => { const s = await nfs.stat(p); return { size: s.size, mtimeMs: s.mtimeMs, isFile: s.isFile(), isDirectory: s.isDirectory() }; }),
  exists: async p => nfs.access(p).then(() => true, () => false),
  mkdir: wrap((p, o) => nfs.mkdir(p, o)),
  rm: wrap((p, o) => nfs.rm(p, o)),
  rename: wrap((a, b) => nfs.rename(a, b)),
};

test('Ordner-Adapter: schreiben, lesen, auflisten, löschen wie ein FileSystemDirectoryHandle', async () => {
  const root = await nfs.mkdtemp(join(tmpdir(), 'tagwerk-'));
  try {
    const dir = dirHandle(api, root + '/Tagwerk');
    assert.equal(dir.name, 'Tagwerk');
    assert.equal(await dir.queryPermission({ mode: 'readwrite' }), 'granted');

    // Ordner fehlt noch: Lesen meldet NotFoundError – wie in Chrome
    await assert.rejects(dir.getFileHandle('tagwerk.json'), { name: 'NotFoundError' });

    const backups = await dir.getDirectoryHandle('backups', { create: true });   // legt auch den Elternordner an
    const fh = await dir.getFileHandle('tagwerk.json', { create: true });
    const w = await fh.createWritable(); await w.write('{"a":'); await w.write('1}'); await w.close();
    assert.equal(await nfs.readFile(root + '/Tagwerk/tagwerk.json', 'utf8'), '{"a":1}');
    assert.equal(await nfs.access(root + '/Tagwerk/tagwerk.json.tmp').then(() => true, () => false), false, 'keine Zwischendatei übrig');

    const file = await (await dir.getFileHandle('tagwerk.json')).getFile();
    assert.equal(await file.text(), '{"a":1}');
    assert.equal(typeof file.lastModified, 'number');

    for (const n of ['tagwerk-2026-11-30.json', 'tagwerk-2026-12-01.json']) {
      const w2 = await (await backups.getFileHandle(n, { create: true })).createWritable(); await w2.write('x'); await w2.close();
    }
    const names = []; for await (const [n] of backups.entries()) names.push(n);
    assert.deepEqual(names.sort(), ['tagwerk-2026-11-30.json', 'tagwerk-2026-12-01.json']);

    await backups.removeEntry('tagwerk-2026-11-30.json');
    const left = []; for await (const [n] of backups.entries()) left.push(n);
    assert.deepEqual(left, ['tagwerk-2026-12-01.json']);

    // Ohne create: fehlender Unterordner
    await assert.rejects(dir.getDirectoryHandle('gibtsnicht'), { name: 'NotFoundError' });
  } finally {
    await nfs.rm(root, { recursive: true, force: true });
  }
});
