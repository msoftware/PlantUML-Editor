# Offene Fragen und Entscheidungen des Auftraggebers

## Entschieden (Abschnitt 12.5)

| Frage                     | Entscheidung                                                                   |
| ------------------------- | ------------------------------------------------------------------------------ |
| Lizenz des Editors        | MIT (ADR-0005)                                                                 |
| Auslieferung              | nur Web-App                                                                    |
| Reihenfolge Diagrammtypen | wie in Kapitel 4                                                               |
| Unternehmens-Theme/Stdlib | nicht vorgesehen                                                               |
| Layout                    | einfach und praktisch, Hell/Dunkel-Umschalter                                  |
| Render-Server             | als Rückfall zulässig, URL frei konfigurierbar; lokaler Renderer ist Standard  |
| Testkorpus                | synthetisch erzeugt (`scripts/gen-corpus.mjs`)                                 |

## Noch offen

1. **NF-05 (Eingabeverzögerung beim Rendern).** Die Engine läuft im same-origin-iframe auf dem Hauptthread; bei
   20 Teilnehmern/100 Nachrichten entsteht eine Blockade von rund 180 ms. Optionen: (a) Engine in einem cross-origin
   iframe auf separater Domain (eigener Prozess), (b) DOM-Shim im Worker, (c) Render-Server. Welche Variante gewünscht ist, ist zu entscheiden.
2. **Render-Server und CORS.** Ein eigener Server muss `Access-Control-Allow-Origin` für die Editor-Origin setzen und
   die PlantUML-Pfade (`/svg/<kodiert>`) bedienen; ein öffentlicher Server sieht die Diagramminhalte.
3. **NF-42 (Gleichheit mit Java-PlantUML).** Ein automatischer Vergleich benötigt eine Java-Laufzeit in der CI.
4. **NF-40 (Browsermatrix).** Firefox/Safari sind nicht automatisiert getestet.
5. **NF-33 (Erstnutzer-Test).** Benötigt reale Testpersonen.
6. **SOLL-Funktionen** FI-07 (Tabs), FI-08/SY-71 (Ordner und lokale Includes), Touch-Pinch (UI-07): zurückgestellt.
7. **IM-03.** Bei mehreren Markdown-Blöcken wird der erste geöffnet; eine Blockauswahl fehlt.
