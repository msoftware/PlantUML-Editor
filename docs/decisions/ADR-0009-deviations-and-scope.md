# ADR-0009: Umfang von Version 1 und dokumentierte Abweichungen

- Status: angenommen
- Bezug: Abschnitt 4, 11 (Meilensteine M0–M5), 12.4/12.5, Abnahmekriterien 10.3

## Umfang

Voll grafisch bearbeitbar sind **Sequenz- und Klassendiagramme**. Alle anderen Typen (Use-Case, Komponenten,
Aktivität, Zustand, Objekt, ER …) werden **nur als Vorschau** gerendert und im Texteditor bearbeitet (Banner
„Nur Vorschau“). Reihenfolge der späteren Typen wie in Kapitel 4 (M6 und folgende).

Kein Unternehmens-Theme, keine Standardbibliothek (Entscheidung des Auftraggebers); einfaches praktisches Layout
mit Hell/Dunkel-Umschalter.

## Bewusste Abweichungen und offene Punkte

| ID        | Abweichung                                                                                         | Begründung / Pfad                                                                                  |
| --------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| NF-05     | Rendern im same-origin-iframe blockiert bei sehr großen Diagrammen den Hauptthread (~180 ms)         | Worker technisch nicht möglich (siehe ADR-0003); Abmilderung durch Entprellung                      |
| NF-12     | `unsafe-eval` nur im Engine-iframe                                                                  | Engine erfordert es; Hauptseite ohne                                                               |
| SY-70     | Standardbibliothek-Includes (`<C4/…>`) werden nicht mitgeliefert                                    | Auftraggeber: keine Stdlib                                                                         |
| SY-71/FI-08 | Lokale Includes über Ordnerzugriff nicht umgesetzt                                                | SOLL; nur im Text sichtbar (opak). Aufnahme in M6                                                  |
| FI-07     | Mehrere Dateien in Tabs nicht umgesetzt                                                             | SOLL; Mehrdiagramm-Dateien sind über die Diagrammauswahl bearbeitbar                               |
| UI-07     | Pinch-Zoom per Touch nur über Trackpad-Geste (Strg + Mausrad); kein eigener Touch-Pinch              | SOLL                                                                                               |
| CV-13, PL-05, SY-32, TX-08, EX-05 | Minikarte, eigene Snippets, abschaltbare Synchronisation, Dokument formatieren, PDF-Export | KANN-Anforderungen, nicht Teil von Version 1                                                  |
| NF-42     | Der Vergleich mit der Java-Referenz läuft nicht in der CI (kein Java im Build-Container)             | Der Editor verwendet dieselbe Engine zum Anzeigen und Exportieren; Test gegen Java als manueller Schritt dokumentiert |
| NF-40     | Safari/Firefox wurden nicht automatisiert geprüft (nur Chromium)                                   | Weitere Playwright-Projekte (Firefox/WebKit) müssen in `playwright.config.ts` ergänzt werden       |
| NF-33     | Usability-Test mit Erstnutzern nicht durchgeführt                                                  | Benutzerhandbuch enthält die Anleitung; Test erfordert Probanden                                   |
