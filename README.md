# Tagwerk

Aufgaben nach Projekten – und jeden Morgen der Plan für heute.

Tagwerk läuft komplett im Browser. Es gibt keinen Server und keine Konten. Deine Daten verlassen den Rechner nicht.

![Tagwerk mit Beispieldaten: oben die Aufgaben für heute mit Fortschritt, darunter das Projekt „Website-Relaunch“ mit Abschnitten und Unteraufgaben](docs/screenshot.png)

## Features

### Funktional

- **Projekte mit Abschnitten, Aufgaben und Unteraufgaben.** Jedes Projekt lässt sich umbenennen, auf- und zuklappen und löschen. Eine Aufgabe, deren Titel mit „:“ endet, wird zum Abschnitt. Aufgaben lassen sich am Griff in andere Projekte und Abschnitte ziehen, Abschnitte in andere Projekte. Das geht auch, wenn das Ziel zugeklappt ist.
- **Tag planen:** Jeden Morgen öffnet sich der Plan für heute automatisch. Zuerst entscheidest du über die Reste von gestern (mitnehmen oder zurücklegen), dann suchst du dir mit der Suche Aufgaben aus allen Projekten zusammen.
- **Heute-Liste** mit Fortschrittsring, aufmunternden Sprüchen und kleiner Feier, wenn alles erledigt ist. Die Reihenfolge lässt sich per Drag & Drop ändern, erledigte Aufgaben wandern nach unten.
- **Echter Tageswechsel um Mitternacht:** Offenes von heute wird zu den Resten von gestern.
- **Wiederkehrende Aufgaben:** täglich bis jährlich, mit festem Termin oder ab Erledigung. Eine abgehakte Aufgabe bekommt sofort den nächsten Termin und ist nach dem Tageswechsel wieder offen, mit frischen Unteraufgaben. Fällige Aufgaben schlägt „Tag planen“ vor (Heute, Später oder Diesmal auslassen), verpasste Termine stapeln sich nicht.
- **Wichtig-Markierung** mit Stern.
- **Gestartet-Markierung** für Aufgaben, an denen du gerade arbeitest, mit dem Hinweis „Gestartet“. Beim Erledigen fällt die Markierung weg.
- **Details zu jeder Aufgabe:** Notizen und Links, die direkt anklickbar sind.
- **Verlauf** aller erledigten Aufgaben, gruppiert nach Tagen, mit Zählern für heute und gestern, einer Serie („Tage in Folge“) und Wiederherstellen.
- **Löschen mit Rückgängig** (⌘Z).
- **Aufräumen:** Erledigte Aufgaben verschwinden nach 14 Tagen aus den Projekten, im Verlauf bleiben sie.
- **Import aus der Notizen-App oder Markdown:** Überschriften werden zu Projekten, Punkte zu Aufgaben, eingerückte Punkte zu Unteraufgaben, fett markierte Punkte zu wichtigen Aufgaben. Formatierter Text aus der Zwischenablage wird erkannt, abgehakte Punkte werden übersprungen. Eine Vorschau zeigt vorher, was entsteht. Bestehende Projekte lassen sich ersetzen oder ergänzen.
- **Aufgaben aus anderen Programmen:** Text, Listen, Links und Mails ins Fenster ziehen, direkt auf ein Projekt, einen Abschnitt oder „Heute“, oder kopieren und mit ⌘V einfügen. Die erste Zeile wird zum Titel, der Rest zur Notiz, eine Liste wird zu mehreren Aufgaben. Ohne Ziel landen sie im Projekt „Eingang“.
- **Komplett mit der Tastatur bedienbar:** Navigieren (↑ ↓ bzw. J K), Erledigen (Leertaste), Für heute (T), Gestartet (S), Wichtig (I), Bearbeiten (↵), Ein- und Ausrücken (⇥ / ⇧⇥), Verschieben (⌥↑ ↓), Löschen (⌘⌫), Tag planen (P), Verlauf (H). <kbd>?</kbd> zeigt alle Tastenkürzel.
- **Backup** als JSON exportieren und wieder einspielen.

### Technisch

- **Läuft komplett im Browser:** kein Server, keine Konten, keine Abhängigkeiten, kein Build-Schritt.
- **Als App installierbar (PWA)** mit eigenem Fenster, Zahl der offenen Heute-Aufgaben am Dock-Icon und Dock-Menü („Tag planen“, „Neue Aufgabe“).
- **Offline nutzbar:** Der Service Worker lädt zuerst aus dem Netz und fällt nur offline auf den Cache zurück.
- **Speicherung in IndexedDB**, dauerhafter Speicher wird beim Browser angefragt.
- **Mehrere Fenster:** Es schreibt immer nur eines (Web Locks API). Die anderen zeigen einen Hinweis und können übernehmen.
- **Speicherordner** (z. B. in iCloud Drive) mit `tagwerk.json`, laufenden Sicherungen (alle 20 Minuten, 30 Tage) und Abgleich mit Konfliktauflösung (siehe [Speicherung](#speicherung)).
- **Strenge Content Security Policy:** nur eigene Skripte aus `/js/`, keine Inline-Skripte. Ein Test sichert das ab.
- **Versioniertes Speicherformat** mit Migrationen.
- **Auch mit dem Finger bedienbar:** Auf Touch-Geräten sind alle Knöpfe sichtbar und groß genug, Sortieren geht per Ziehen am Griff, Ein- und Ausrücken über die Details. Der sichere Bereich (Notch, Home-Indikator) wird freigehalten.
- **Rücksicht auf „Bewegung reduzieren“:** Animationen werden dann abgeschaltet.
- **Getestet** mit `node --test`: Parser, Modell, Tageswechsel, Migration, Abgleich und CSP.

## Entwickeln

Kein Build-Schritt. Native ES-Module, keine Abhängigkeiten.

```bash
npm run dev     # http://localhost:8765
npm test        # node --test
```

## Aufbau

| Datei | Inhalt |
|---|---|
| `public/index.html`, `public/app.css` | Seite und Styles |
| `public/js/state.js` | Zustand, Speicherformat (Schema-Version) und Migrationen |
| `public/js/model.js` | Datenmodell: Projekte → Abschnitte → Aufgaben → Unteraufgaben |
| `public/js/parser.js` | Import aus der Notizen-App bzw. Markdown |
| `public/js/capture.js` | Text, Listen, Links und Mails von außen (Drag & Drop, ⌘V) → Aufgaben |
| `public/js/day.js` | Tageswechsel, Reste von gestern, fällige wiederkehrende Aufgaben, automatisches „Tag planen“ |
| `public/js/repeat.js` | Wiederkehrende Aufgaben: Regeln, nächster Termin, Texte |
| `public/js/store.js` | Speicherung in IndexedDB, Schreibsperre für mehrere Fenster |
| `public/js/filesync.js` | Speicherordner: `tagwerk.json`, Tagessicherungen, Abgleich |
| `public/js/syncrules.js` | Regeln für den Abgleich Browser ⇄ Datei (testbar ohne DOM) |
| `public/js/pwa.js` | Service Worker, Installieren, Dock-Badge |
| `public/js/host.js` | Erkennt das Claude-Artifact bzw. die daraus installierte App: Dock, Menüleiste, Dateizugriff |
| `public/js/desktopfs.js` | Speicherordner über die Desktop-API, in der Form eines `FileSystemDirectoryHandle` |
| `artifact/index.html` | Einstiegsseite für das Claude-Artifact |
| `public/js/ui.js` | Oberfläche, Overlays, Tastatur |
| `public/sw.js`, `public/manifest.webmanifest` | PWA |
| `tests/` | Tests für Parser, Modell, Tageswechsel, Migration, Abgleich |

## Speicherung

1. **IndexedDB im Browser:** schnelle Arbeitskopie, `navigator.storage.persist()` wird angefragt. Es schreibt immer nur ein Fenster, dafür sorgt die Web Locks API.
2. **Speicherordner** (Chrome, Edge, Brave, Arc), z. B. in iCloud Drive:
   - `tagwerk.json` enthält immer den aktuellen Stand.
   - `backups/tagwerk-JJJJ-MM-TT-HHMM.json` enthält einen früheren Stand, benannt nach dessen Speicherzeit. Gesichert wird vor dem Überschreiben: beim ersten Speichern nach dem Start, danach höchstens alle 20 Minuten und nur, wenn sich der Stand seit der letzten Sicherung geändert hat. Die Sicherungen der letzten 24 Stunden bleiben alle erhalten, davor der letzte Stand jedes Tages für 30 Tage. Wird `tagwerk.json` geleert, landet der Stand davor immer zusätzlich als `backups/vor-dem-leeren-….json`.
   - Beim Start und beim Zurückkehren ins Fenster wird abgeglichen. Hat sich nur eine Seite geändert, gewinnt sie. Haben sich beide geändert, fragt Tagwerk nach, und der andere Stand landet als `backups/konflikt-….json`.

## Deployment

Netlify ist mit diesem Repository verbunden, `netlify.toml` setzt `publish = "public"` ohne Build. Jeder Push auf `main` geht live unter https://mein-tagwerk.netlify.app. Der Service Worker lädt immer zuerst aus dem Netz und fällt nur offline auf den Cache zurück. Deshalb gibt es keine Versionsnummer, die man pflegen müsste.

### Prototyp: als Claude-Artifact-App

Dieselben Dateien lassen sich als Claude-Artifact veröffentlichen: `artifact/index.html` als Seite, dazu `app.css`, `js/*.js` und `icons/icon-512.png` als zusätzliche Dateien, mit den Capabilities `desktop` und `downloads`. In der Claude-Desktop-App lässt sich das Artifact über **Als App installieren** als eigene App einrichten.

- `host.js` erkennt die Umgebung. Außerhalb von claude.ai ändert sich nichts.
- In der installierten App schreibt Tagwerk über die Desktop-API in einen Ordner, den du als Pfad angibst (Vorschlag: iCloud Drive). Der Pfad steht in `~/Library/Application Support/Tagwerk/ordner.json`, damit er auch ohne Browser-Speicher erhalten bleibt. Den Dateizugriff („full-access“) erfragt die App nach jeder neuen Version erneut.
- Dazu kommen die Zahl der offenen Heute-Aufgaben am Dock-Icon und eine Menüleiste: Neue Aufgabe ⌘N, Tag planen ⇧⌘P, Verlauf ⇧⌘H, Backup ⇧⌘E. Ein Backup landet in `~/Downloads`.
- Im Artifact gibt es keinen Service Worker und kein `confirm()`/`prompt()`. Rückfragen laufen deshalb überall über einen eigenen Dialog.

## Fahrplan

- [x] **M1** – Module, IndexedDB, echter Tageswechsel, Tests
- [x] **M2** – Speicherordner mit `tagwerk.json` und täglichen Sicherungen
- [x] **M3** – PWA (Manifest, Service Worker, Dock-Badge, Dock-Menü), `netlify.toml`
- [x] **M4** – Import aus formatierter Zwischenablage (HTML aus Notizen), Projekte umbenennen und löschen, erledigte Aufgaben nach 14 Tagen aus den Projekten räumen (im Verlauf bleiben sie)
- [x] **M5** – Wiederkehrende Aufgaben (täglich bis jährlich, fester Termin oder ab Erledigung), fällige werden beim Planen vorgeschlagen

## Lizenz

[MIT](LICENSE)
