# PlantUML-Editor

Grafischer Editor für PlantUML im Browser: Diagramme per Drag-and-drop bearbeiten wie in draw.io, während der
PlantUML-Text die einzige Wahrheit bleibt. Jede Mausaktion ändert nur die fachlich betroffenen Zeilen; Kommentare,
Formatierung und unbekannte Konstrukte bleiben unverändert.

* Voll grafisch bearbeitbar: **Sequenz- und Klassendiagramme**; alle anderen Typen als Vorschau.
* Rendering lokal mit der PlantUML-Engine (`@plantuml/core`) – kein Server, kein Tracking, offlinefähig (PWA).
* Gemeinsames Rückgängig/Wiederholen für Text und Grafik, Auswahl-Synchronisation, Import/Export (SVG, PNG, `.puml`).

![Übersicht](docs/images/01-uebersicht-sequenz.png)

## Schnellstart

```
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # statische Seite nach apps/web/dist (z. B. GitHub Pages)
```

Voraussetzungen: Node.js (die CI nutzt 24) und pnpm.

## Dokumentation

| Dokument                                | Inhalt                                                           |
| --------------------------------------- | ---------------------------------------------------------------- |
| `docs/benutzerhandbuch.md`              | Bedienung mit Screenshots                                        |
| `docs/entwicklerhandbuch.md`            | Architektur, Einfügeregeln, „neuen Diagrammtyp hinzufügen“       |
| `docs/decisions/`                       | Architekturentscheidungen (ADR-0001 … 0009) und Abweichungen     |
| `docs/traceability.md`                  | Anforderung → Umsetzung → Test                                   |
| `docs/plan/M0.md … M5.md`               | Meilensteine                                                     |
| `docs/open-questions.md`                | Entscheidungen und offene Fragen                                 |
| `Anforderungsdokument …md`              | Ausgangsanforderungen                                            |

## Qualitätssicherung

`pnpm typecheck`, `pnpm lint`, `pnpm test` (inkl. Property-Test), `pnpm test:cov`, `pnpm licenses`, `npx playwright test`
– dieselben Schritte laufen in `.github/workflows/ci.yml`.

## Lizenz

MIT, siehe `LICENSE`. Die mitgelieferte PlantUML-Engine steht unter ihrer eigenen (MIT-)Lizenz, siehe
`apps/web/public/engine/LICENSE`.
