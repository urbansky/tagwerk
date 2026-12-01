/* Ordner über die Desktop-API einer Claude-Artifact-App – im Format eines FileSystemDirectoryHandle,
   soweit filesync.js es braucht (getFileHandle, getDirectoryHandle, entries, removeEntry, Rechte). */

const notFound = path => Object.assign(new Error(`Nicht gefunden: ${path}`), { name: 'NotFoundError' });
const mapErr = (e, path) => (e && /^ENOENT/.test(e.message || '')) ? notFound(path) : e;
const join = (dir, name) => dir.replace(/\/+$/, '') + '/' + name;
const baseName = path => path.replace(/\/+$/, '').split('/').pop() || path;

function fileHandle(api, path){
  return {
    kind: 'file', name: baseName(path),
    async getFile(){
      let st;
      try { st = await api.stat(path); } catch (e) { throw mapErr(e, path); }
      return {
        lastModified: Math.round(st.mtimeMs),
        async text(){ try { return await api.readFile(path, 'utf8'); } catch (e) { throw mapErr(e, path); } },
      };
    },
    async createWritable(){
      let buf = '';
      return {
        async write(text){ buf += text; },
        // Wie Chrome: erst in eine Zwischendatei schreiben, dann tauschen – so liegt nie eine halbe Datei im Ordner
        async close(){ const tmp = path + '.tmp'; await api.writeFile(tmp, buf, 'utf8'); await api.rename(tmp, path); },
      };
    },
  };
}

/** api: das fs-Modul von claude.use("desktop") (oder etwas mit derselben Form), path: absoluter Pfad oder ~/… */
export function dirHandle(api, path){
  return {
    kind: 'directory', name: baseName(path), path,
    async queryPermission(){ return 'granted'; },
    async requestPermission(){ return 'granted'; },
    async getFileHandle(name, { create = false } = {}){
      const p = join(path, name);
      if (!create && !(await api.exists(p))) throw notFound(p);
      return fileHandle(api, p);
    },
    async getDirectoryHandle(name, { create = false } = {}){
      const p = join(path, name);
      if (!(await api.exists(p))) {
        if (!create) throw notFound(p);
        await api.mkdir(p, { recursive: true });
      }
      return dirHandle(api, p);
    },
    async *entries(){
      let list;
      try { list = await api.readdir(path); } catch (e) { throw mapErr(e, path); }
      for (const e of list) yield [e.name, e.isDirectory ? dirHandle(api, join(path, e.name)) : fileHandle(api, join(path, e.name))];
    },
    async removeEntry(name){ await api.rm(join(path, name)); },
  };
}
