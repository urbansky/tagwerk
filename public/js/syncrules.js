/* Regeln für den Abgleich Browser ⇄ Datei und für die Sicherungen (ohne DOM, damit testbar) */
import { dayKey } from './repeat.js';

export const isEmpty = rec => !rec || !rec.data || !Array.isArray(rec.data.projects) || !rec.data.projects.length;

/**
 * Welcher Stand gilt?
 * @param local  Stand im Browser { savedAt, data } oder null
 * @param file   Inhalt von tagwerk.json { savedAt, data } oder null
 * @param lastSynced  savedAt des zuletzt abgeglichenen Stands (oder null)
 * @returns 'write' (Browser → Datei) | 'read' (Datei → Browser) | 'same' | 'conflict'
 */
export function decide(local, file, lastSynced){
  if (!file) return 'write';
  if (!local) return 'read';
  if (file.savedAt && file.savedAt === local.savedAt) return 'same';
  if (lastSynced == null && isEmpty(local)) return 'read';   // frischer Browser, vorhandener Ordner
  const fileChanged = !file.savedAt || file.savedAt !== lastSynced;
  const localChanged = local.savedAt !== lastSynced;
  if (fileChanged && !localChanged) return 'read';
  // Ein leerer Stand überschreibt nie still eine Datei mit Projekten – absichtlich geleert oder ein Fehler? Lieber fragen.
  if (!fileChanged && localChanged) return isEmpty(local) && !isEmpty(file) ? 'conflict' : 'write';
  return 'conflict';
}

/* ---------- Sicherungen ---------- */
// tagwerk-JJJJ-MM-TT-HHMM.json = Stand mit dieser Uhrzeit; ältere Versionen schrieben tagwerk-JJJJ-MM-TT.json (Tagesbeginn)
export const BACKUP_RE = /^tagwerk-(\d{4})-(\d{2})-(\d{2})(?:-(\d{2})(\d{2}))?\.json$/;
const pad = n => String(n).padStart(2, '0');
/** Dateiname für die Sicherung eines Stands, benannt nach dessen savedAt */
export function backupName(savedAt){
  const d = new Date(savedAt);
  return `tagwerk-${dayKey(d)}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

export const BACKUP_EVERY = 20 * 60e3;
/** Vor dem Schreiben sichern? Beim ersten Schreiben nach dem Start (lastAt = null), danach höchstens alle 20 Minuten. */
export const backupDue = (lastAt, now = Date.now()) => lastAt == null || now - lastAt >= BACKUP_EVERY;

function parseBackups(names){
  return names.map(n => {
    const m = BACKUP_RE.exec(n);
    return m && { n, day: `${m[1]}-${m[2]}-${m[3]}`, t: new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() };
  }).filter(Boolean).sort((a, b) => b.t - a.t);
}
/** Name der neuesten Sicherung oder null */
export const latestBackup = names => parseBackups(names)[0]?.n ?? null;

/**
 * Welche Sicherungen sollen weg? Alle der letzten `hours` Stunden (gemessen an der neuesten) bleiben,
 * davor nur die letzte jedes Tages – für die neuesten `days` Tage mit Sicherungen. Fremde Dateien bleiben unberührt.
 * Gezählt wird nach Tagen mit Sicherungen, nicht nach Kalender: Nach einer langen Pause bleibt so nicht nichts übrig.
 */
export function backupsToDelete(names, { hours = 24, days = 30 } = {}){
  const list = parseBackups(names);
  if (!list.length) return [];
  const recent = list[0].t - hours * 3600e3;
  const keepDays = new Set([...new Set(list.map(b => b.day))].slice(0, days));
  const seen = new Set();
  return list.filter(b => {
    const lastOfDay = !seen.has(b.day); seen.add(b.day);
    return !(b.t > recent || (lastOfDay && keepDays.has(b.day)));
  }).map(b => b.n);
}

/** Kurze Zusammenfassung eines Stands für den Konflikt-Dialog */
export function summarize(rec){
  let open = 0, projects = 0;
  const count = list => list.forEach(n => {
    if (n.type === 'section') return count(n.children || []);
    if (!n.done) open += 1 + (n.children || []).filter(c => !c.done).length;
  });
  for (const p of (rec && rec.data && rec.data.projects) || []) { projects++; count(p.items || []); }
  return { projects, open, savedAt: rec && rec.savedAt || null };
}
