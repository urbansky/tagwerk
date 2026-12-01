import { start, runAction, askFolder } from './ui.js';
import { registerSW } from './pwa.js';
import { host, detectHost, isDesktopApp, setupDesktop, loadFolderPath, saveFolderPath, fullAccess, requestFullAccess } from './host.js';
import { useBackend } from './filesync.js';
import { dirHandle } from './desktopfs.js';

await detectHost();
if (!host.artifact) registerSW();               // im Claude-Artifact gibt es keinen Service Worker
else if (isDesktopApp()) useBackend({
  handle: path => dirHandle(host.desktop.fs, path),
  ask: askFolder,
  load: loadFolderPath,
  save: saveFolderPath,
  granted: fullAccess,
  request: requestFullAccess,
});
else useBackend(null);                          // Artifact ohne App: kein Ordnerzugriff

await start();
setupDesktop(runAction);
