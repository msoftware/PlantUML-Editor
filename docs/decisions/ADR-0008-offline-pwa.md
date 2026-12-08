# ADR-0008: Offline-Betrieb und Service Worker

- Status: angenommen
- Bezug: NF-07, NF-43, NF-06

## Entscheidung

- Die Anwendung ist eine **statische Website**. `vite-plugin-pwa` erzeugt den Service Worker (Workbox, `generateSW`).
- Das **Oberflächen-Bundle** wird beim ersten Besuch vorab zwischengespeichert und startet danach ohne Netzwerk.
- Die **Engine** (rund 7 MB, mehrere Dateien) wird vom Service Worker im Hintergrund **mitvorgeladen** und im Cache gehalten, damit
  die App danach offline rendern kann. Der Start der Oberfläche hängt davon nicht ab; die Engine wird erst beim
  ersten Rendern vom iframe geladen (NF-07, lazy).
- `engine/**` ist von `navigateFallback` ausgenommen: Würde `frame.html` auf `index.html` zurückfallen, lädt der
  iframe die gesamte App statt der Engine (im E2E-Test „Offline“ entdeckt und behoben).
- Der PWA-Manifest-Eintrag erlaubt die Installation als App. Entwürfe liegen in IndexedDB (FI-05), Einstellungen in localStorage.

## Messung

Start bis erste Grafik (Chromium, lokal): rund 0,9 s (NF-06 < 3 s). Grafik-Update bei 20 Teilnehmern/80 Nachrichten
rund 230 ms nach der Änderung (NF-04 < 500 ms).
