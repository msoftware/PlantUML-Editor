# ADR-0005: Lizenz des Editors und der Abhängigkeiten

- Status: angenommen
- Bezug: NF-50, NF-51, NF-52, Abschnitt 12.5

## Entscheidung

- Der Editor steht unter der **MIT-Lizenz** (Festlegung des Auftraggebers; Datei `LICENSE`).
- Als Engine dient `@plantuml/core` unter **MIT** (von PlantUML unter mehreren Lizenzen angeboten; gewählt wird die MIT-Variante).
  Lizenztext und Hinweise liegen unter `apps/web/public/engine/LICENSE` und werden mit ausgeliefert.
- Alle weiteren Abhängigkeiten müssen eine freizügige Lizenz haben (MIT, ISC, BSD, Apache-2.0, MPL-2.0, 0BSD,
  BlueOak, CC0/CC-BY-4.0, Zlib, Unlicense). Copyleft (GPL/LGPL/AGPL/EPL) ist nur nach dokumentierter Freigabe zulässig.
- `scripts/check-licenses.mjs` (`pnpm licenses`) prüft **alle** installierten Pakete automatisch in der CI und bricht
  bei nicht erlaubten Lizenzen ab. Ausnahmen stehen mit Begründung im Skript (aktuell nur die Datenpakete
  `spdx-exceptions` und `spdx-ranges` des Lizenzprüfers selbst, CC-BY-3.0, Entwicklungswerkzeug, nicht ausgeliefert).

## Folgen

- Die Anwendung darf frei weitergegeben und auch kommerziell genutzt werden.
- Neue Abhängigkeiten werden beim Hinzufügen gegen die Liste geprüft.
