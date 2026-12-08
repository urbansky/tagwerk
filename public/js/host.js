/* Läuft Tagwerk als Claude-Artifact – oder sogar als daraus installierte Desktop-App?
   Außerhalb von claude.ai (z. B. auf Netlify) bleibt alles beim Alten. */

export const host = { artifact: false, desktop: null, downloads: null };

/** Volle Desktop-App: eigenes Fenster mit Zugriff auf Dateien, Menü und Dock */
export const isDesktopApp = () => !!(host.desktop && host.desktop.fs);

async function waitForClaude(ms = 1500){
  if (typeof window === 'undefined') return null;
  if (window.claude?.use) return window.claude;
  if (window === window.top) return null;         // nicht eingebettet: sicher kein Artifact
  for (let t = 0; t < ms; t += 50) {
    await new Promise(r => setTimeout(r, 50));
    if (window.claude?.use) return window.claude;
  }
  return null;
}

export async function detectHost(){
  const claude = await waitForClaude();
  if (!claude) return host;
  host.artifact = true;
  const [desktop, downloads] = await Promise.all([
    claude.use('desktop').catch(() => null),
    claude.use('downloads').catch(() => null),
  ]);
  host.desktop = desktop; host.downloads = downloads;
  return host;
}

/* ---------- Installieren aus der Claude-Desktop-App ---------- */
export async function installState(){
  try { return (await host.desktop?.install?.state()) || 'unavailable'; } catch { return 'unavailable'; }
}
/** Muss direkt aus einem Klick heraus aufgerufen werden */
export function requestInstall(){
  return host.desktop.install.request().catch(() => 'failed');
}

/* ---------- Dock ---------- */
export function setDockBadge(n){
  if (!isDesktopApp()) return;
  host.desktop.app.dock.setBadge(n ? String(n) : '').catch(() => {});
}
function setDockIcon(){
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    c.getContext('2d').drawImage(img, 0, 0, 256, 256);
    host.desktop.app.dock.setIcon(c.toDataURL('image/png')).catch(() => {});
  };
  img.src = 'icons/icon-512.png';
}

/* ---------- Menüleiste ---------- */
function setMenu(run){
  host.desktop.Menu.setApplicationMenu([
    { label: 'Ablage', submenu: [
      { label: 'Neue Aufgabe', accelerator: 'CmdOrCtrl+N', click: () => run('new') },
      { label: 'Tag planen', accelerator: 'CmdOrCtrl+Shift+P', click: () => run('plan') },
      { label: 'Verlauf', accelerator: 'CmdOrCtrl+Shift+H', click: () => run('history') },
      { type: 'separator' },
      { label: 'Speicherort …', click: () => run('storage') },
      { label: 'Backup exportieren', accelerator: 'CmdOrCtrl+Shift+E', click: () => run('export') },
    ] },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ]).catch(e => console.warn('Menü:', e));
}

/** Nach dem Start: Icon, Menü. run(action) führt 'new' | 'plan' | 'history' | 'storage' | 'export' aus. */
export function setupDesktop(run){
  if (!isDesktopApp()) return;
  setDockIcon();
  setMenu(run);
}

/* ---------- Dateizugriff („full-access“) – nach jeder neuen Version fragt die App erneut ---------- */
export async function fullAccess(){
  try { return (await host.desktop.permissions.state('full-access')) === 'granted'; } catch { return false; }
}
/** Muss aus einem Klick heraus aufgerufen werden */
export async function requestFullAccess(){
  try { return (await host.desktop.permissions.request(['full-access']))['full-access'] === 'granted'; } catch { return false; }
}

/* ---------- Speicherordner merken – auch wenn der Browser-Speicher des Artifacts verloren geht ---------- */
async function configPath(){
  const os = await host.desktop.os.platform().catch(() => 'darwin');
  return os === 'darwin' ? '~/Library/Application Support/Tagwerk/ordner.json' : '~/.tagwerk/ordner.json';
}
export async function loadFolderPath(){
  try { return JSON.parse(await host.desktop.fs.readFile(await configPath(), 'utf8')).path || null; }
  catch { return null; }
}
export async function saveFolderPath(path){
  const p = await configPath();
  await host.desktop.fs.mkdir(p.replace(/\/[^/]+$/, ''), { recursive: true });
  await host.desktop.fs.writeFile(p, JSON.stringify({ path }, null, 2), 'utf8');
}
export async function suggestFolder(){
  const icloud = '~/Library/Mobile Documents/com~apple~CloudDocs';
  const fs = host.desktop.fs;
  return (await fs.exists(icloud).catch(() => false)) ? icloud + '/Tagwerk' : '~/Documents/Tagwerk';
}

/* ---------- Links zu Mails (message://…) ---------- */
/** Im Fenster der App öffnen nur http(s)-Links von selbst. Gibt false zurück, wenn der Browser den Link öffnen soll. */
export function openMailLink(url){
  if (!isDesktopApp() || !/^message:/i.test(url)) return false;
  host.desktop.childProcess.spawn('open', [url]).on('error', e => console.warn('Mail öffnen:', e));
  return true;
}

/* ---------- Datei speichern (Backup) ---------- */
/** Gibt den Pfad (App), true (Download angeboten) oder false zurück */
export async function saveFile(name, text){
  if (isDesktopApp()) {
    const path = `~/Downloads/${name}`;
    await host.desktop.fs.writeFile(path, text, 'utf8');
    host.desktop.shell.showItemInFolder(path).catch(() => {});
    return path;
  }
  if (host.downloads) {
    try { await host.downloads.save({ filename: name, data: text }); return true; }
    catch { return false; }
  }
  return false;
}
