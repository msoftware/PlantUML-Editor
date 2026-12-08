# Nachverfolgbarkeit: Anforderung → Umsetzung → Test

Status: **Erfüllt** · **Teilweise** · **Offen** · **Abweichung** (bewusst, siehe ADR-0009).
„Tests“ nennt automatisierte Tests, die die ID im Titel oder in der Fallbezeichnung tragen
(`E2E` = `test/e2e/*.spec.ts`, `Fall` = `packages/core-edit/test/cases/<ID>_*`, `Unit` = Vitest).
Wo kein Test genannt ist, wird die Anforderung nur indirekt (über Abläufe A–D) oder manuell geprüft.

## 5. Benutzeroberfläche

| ID | Status | Umsetzung | Tests |
| --- | --- | --- | --- |
| UI-01 | Erfüllt | `App.svelte`, `Menubar`, `Palette`, `Outline`, `Canvas`, `Editor`, `Properties` | E2E Abläufe |
| UI-02 | Erfüllt | Ansichtsmodi in `App.svelte`, Einstellungen in `state.svelte.ts` | – |
| UI-03 | Erfüllt | Teiler mit Tastatur, Einklappen, `puml.settings` | E2E axe (Separatoren) |
| UI-04 | Erfüllt | Statusleiste `App.svelte` | – |
| UI-05 | Erfüllt | Systemvorgabe + Umschalter (`app.css`) | E2E axe hell/dunkel |
| UI-06 | Erfüllt | `i18n.ts` (DE/EN) | – |
| UI-07 | Teilweise | Mindestbreite 1024 px; Zoom per Strg+Mausrad/Trackpad, kein eigener Touch-Pinch | – |
| CV-01 | Erfüllt | `Canvas.svelte`, `buildExportSvg` | E2E |
| CV-02 | Teilweise | Strg+Mausrad, Tasten, Anpassen, 100 %; kein Touch-Pinch | – |
| CV-03 | Erfüllt | Leertaste/mittlere Taste/Scrollen | – |
| CV-04 | Erfüllt | `hit.ts` (Toleranz ≥ 8 px) | – |
| CV-05 | Erfüllt | Klick, Umschalt/Strg, Gummiband | E2E |
| CV-06 | Erfüllt | `actions.ts` Inline-Bearbeitung | E2E |
| CV-07 | Erfüllt | Kontextmenü (`Overlays.svelte`, `packages/ui`) | E2E |
| CV-08 | Erfüllt | Verbindungsgriffe, `connect-seq`/`connect-cls` | E2E |
| CV-09 | Erfüllt | Einfügemarke, Container-Hervorhebung | E2E |
| CV-10 | Erfüllt | `Interactions.cancel` | E2E „Esc bricht das Ziehen ab (CV-10)“ |
| CV-11 | Erfüllt | Hinweis „Nur im Text bearbeitbar“ (`Canvas.svelte`) | – |
| CV-12 | Erfüllt | Tab/Umschalt+Tab, Alt+Pfeil (`actions.ts`) | E2E `sync.spec.ts` |
| CV-13 | Offen | Minikarte nicht umgesetzt (KANN) | – |
| PL-01 | Erfüllt | `packages/ui/src/modules.ts` | E2E |
| PL-02 | Erfüllt | Symbole und Tooltips mit Quelltext | – |
| PL-03 | Erfüllt | Ziehen und Tastatur (`insertFromPalette`) | E2E „Palette per Tastatur“ |
| PL-04 | Erfüllt | Suchfeld | – |
| PL-05 | Offen | Eigene Snippets (KANN) | – |
| PR-01 | Erfüllt | `Properties.svelte`, `propertyFields` | E2E |
| PR-02 | Erfüllt | Ein Undo-Schritt je Änderung | Fall `SQ-11_*`, `CL-07_*` |
| PR-03 | Erfüllt | Mehrfachauswahl mit „gemischt“ | – |
| PR-04 | Teilweise | Titel, Kopf-/Fußzeile, `!theme`, skinparam, Autonummer, Monochrom, Schatten, Schrift; **Legende fehlt** | Fall `PR-04_*` |
| PR-05 | Erfüllt | „Im Text anzeigen“ | – |
| PR-06 | Erfüllt | Farbvorschläge (`datalist`) | – |
| TX-01 | Erfüllt | `packages/lang-plantuml` | – |
| TX-02 | Erfüllt | Diagnose + Problemliste | E2E Ablauf D |
| TX-03 | Erfüllt | Autovervollständigung | – |
| TX-04 | Erfüllt | Strg/Cmd+Klick (`Editor.svelte`) | – |
| TX-05 | Erfüllt | F2 im Text, Umbenennen in Grafik | E2E `TX-05`, Fall `SY-15_*` |
| TX-06 | Teilweise | Fragmente, Pakete, Klassenrümpfe, Notizen, Klammerblöcke; `if/endif` nicht | – |
| TX-07 | Erfüllt | Suchen/Ersetzen, Mehrfachcursor, Klammern, Strg+/ | – |
| TX-08 | Offen | Dokument formatieren (KANN) | – |

## 6. Synchronisation

| ID | Status | Umsetzung | Tests |
| --- | --- | --- | --- |
| SY-01 | Erfüllt | `core-parser` | Unit `corpus.test.ts`, `parser.test.ts` |
| SY-02 | Erfüllt | fehlertoleranter Parser | Unit, E2E |
| SY-03 | Erfüllt | opake Blöcke | Unit `parser.test.ts`, Fall `SY-03_*` |
| SY-04 | Erfüllt | mehrzeilige Konstrukte | Unit |
| SY-10 | Erfüllt | `computeEdits` | Fälle mit Zeilenobergrenze |
| SY-11 | Erfüllt | Stil-Erkennung | Fall `SY-11_style-tabs-and-crlf` |
| SY-12 | Erfüllt | Einfügeregeln, `docs/entwicklerhandbuch.md` | Fälle `SQ-01_*`, `CL-01_*` |
| SY-13 | Erfüllt | eindeutige Namen | Fall `SQ-01_add-participant-unique-name` |
| SY-14 | Erfüllt | implizite Elemente | Fall `SY-14_*`, `SQ-02_move-implicit-*` |
| SY-15 | Erfüllt | Umbenennen mit/ohne Alias | Fälle `SY-15_*` |
| SY-16 | Erfüllt | kaskadierendes Löschen, Rückfrage > 3 Zeilen | Fälle `SY-16_*`, E2E |
| SY-17 | Erfüllt | Verschieben in Container, Qualifizieren | Fälle `CL-02_*`, E2E |
| SY-18 | Erfüllt | Kopieren/Einfügen (`actions.ts`) | Unit `exec.test.ts` |
| SY-19 | Erfüllt | Selbstschutz in `executeCommand` | Unit `exec.test.ts`, `property.test.ts` |
| SY-20 | Erfüllt | Pipeline `state.svelte.ts` | E2E |
| SY-21 | Erfüllt | stabile IDs | Unit, E2E |
| SY-22 | Erfüllt | „neuester gewinnt“ (`RenderService`) | kein eigener automatisierter Test |
| SY-30 | Erfüllt | `Editor.svelte` | E2E `sync.spec.ts` |
| SY-31 | Erfüllt | `cursorId`, `Canvas.svelte` | E2E `sync.spec.ts` |
| SY-32 | Offen | Abschaltbare Synchronisation (KANN) | – |
| SY-40 | Erfüllt | ADR-0004 | – |
| SY-41 | Erfüllt | `packages/mapping` | E2E |
| SY-42 | Erfüllt | Entwicklermodus | – |
| SY-43 | Erfüllt (nicht benötigt) | ADR-0004 | – |
| SY-50 | Erfüllt | Grafik veraltet, Bearbeitung gesperrt (`interactive`) | E2E Ablauf D |
| SY-51 | Erfüllt | `editable` / `interactive` | E2E |
| SY-52 | Erfüllt | Fehler mit Zeilennummer | E2E |
| SY-60 | Erfüllt | `DocumentStore` | Unit `store.test.ts`, E2E |
| SY-61 | Erfüllt | Auswahl im Undo-Schritt | Unit `store.test.ts` |
| SY-62 | Erfüllt | ≥ 200 Schritte | Unit `store.test.ts` |
| SY-70 | Abweichung | keine Stdlib (Entscheidung Auftraggeber) | – |
| SY-71 | Offen | lokale Includes (SOLL) | – |
| SY-72 | Erfüllt | Includes/Makros als opak | Unit `parser.test.ts` |
| SY-73 | Erfüllt | Prüfung beim Fokuswechsel, Dialog Neu laden/Behalten | – (File System Access in Playwright nicht verfügbar) |

## 7. Diagrammtypen

| ID | Status | Fälle |
| --- | --- | --- |
| SQ-01 … SQ-11 | Erfüllt | je mindestens ein Fall `SQ-xx_*` (Ablauf A als E2E) |
| CL-01 … CL-09 | Erfüllt | je mindestens ein Fall `CL-xx_*` |
| CL-10 | Erfüllt | Fälle `CL-10_*` (`SetMembersHidden`, Eigenschaften-Panel „Mitglieder ausblenden“); global: `PR-04_hide-empty-members` |

## 8. Dateien, Import, Export

| ID | Status | Umsetzung | Tests |
| --- | --- | --- | --- |
| FI-01 | Erfüllt | Vorlagen `TEMPLATES` | – |
| FI-02 | Erfüllt | Öffnen und Ziehen | – |
| FI-03 | Erfüllt | File System Access API, Rückfall Download | – |
| FI-04 | Erfüllt | BOM/Zeilenenden | Fall `SY-11_*`, E2E |
| FI-05 | Erfüllt | IndexedDB-Entwurf alle 5 s | E2E `sync.spec.ts` |
| FI-06 | Erfüllt | `beforeunload` | – |
| FI-07 | Offen | Tabs (SOLL) | – |
| FI-08 | Offen | Ordner (SOLL) | – |
| FI-09 | Erfüllt | URL-Fragment `#…` | – |
| IM-01 | Erfüllt | Einfügen Text/kodierte URL | – |
| IM-02 | Erfüllt | SVG/PNG-Import | – |
| IM-03 | Teilweise | erster Markdown-Block | – |
| EX-01 | Erfüllt | SVG mit Quelltext (abschaltbar) | E2E |
| EX-02 | Erfüllt | PNG 1×–3×, transparent/weiß | – |
| EX-03 | Erfüllt | `.puml` | – |
| EX-04 | Erfüllt | Zwischenablage SVG/PNG | – |
| EX-05 | Offen | PDF (KANN) | – |
| EX-06 | Erfüllt | Markdown-Schnipsel | – |

## 9. Nicht-funktional

| ID | Status | Umsetzung / Messung | Tests |
| --- | --- | --- | --- |
| NF-01 / NF-02 | Erfüllt | < 25 ms / < 150 ms | Unit `corpus.test.ts` |
| NF-03 | Teilweise | Overlay-Updates ohne Neuaufbau der Grafik; 60 fps/Frame-Budget nicht automatisiert gemessen | – |
| NF-04 | Erfüllt | ca. 230 ms (20×80) | E2E `quality.spec.ts` |
| NF-05 | Abweichung | Hauptthread ~180 ms bei sehr großen Diagrammen | ADR-0003 |
| NF-06 | Erfüllt | ca. 0,9 s gemessen; der Test prüft großzügig < 5 s | E2E `quality.spec.ts` |
| NF-07 | Erfüllt | Engine lazy, per Service Worker vorgeladen | E2E Offline |
| NF-10 | Erfüllt | keine externen Anfragen | E2E „Datenschutz“ |
| NF-11 | Erfüllt | DOMPurify | – |
| NF-12 | Abweichung | `unsafe-eval` nur im Engine-iframe | ADR-0003/0007 |
| NF-13 | Erfüllt | Sperre + Banner + Einstellung | E2E `sync.spec.ts` |
| NF-14 | Erfüllt | Render-Server nur explizit, Anzeige | E2E „Datenschutz“ |
| NF-20 | Erfüllt | Undo, SY-19, Autosave | Unit, Property |
| NF-21 | Erfüllt | Timeout 10 s, Neustart (`IframeRenderer`) | kein automatisierter Test |
| NF-22 | Erfüllt | globaler Handler, lokales Protokoll | E2E `sync.spec.ts` |
| NF-30 | Erfüllt | Tastaturbedienung, Fokus sichtbar | E2E Palette per Tastatur |
| NF-31 | Erfüllt | axe ohne Verstöße (hell/dunkel) | E2E `quality.spec.ts` |
| NF-32 | Teilweise | Übersicht (`?`, Strg+/); Kürzel nicht konfigurierbar | E2E `sync.spec.ts` |
| NF-33 | Offen | kein Usability-Test | – |
| NF-40 | Teilweise | nur Chromium automatisiert | – |
| NF-41 | Erfüllt | Engine gepinnt, Version in Statusleiste | – |
| NF-42 | Offen | kein Java-Vergleich in der CI | – |
| NF-43 | Erfüllt | statischer Build | E2E Offline |
| NF-44 | Erfüllt | Kernpakete nutzen weder DOM noch Framework (Quelltext-Suche nach `document`/`window`/`navigator`/`localStorage` ohne Treffer); `tsconfig.base.json` enthält jedoch `lib: DOM`, ein Typ-Test dafür fehlt | – |
| NF-50 | Erfüllt | MIT-Lizenzvariante der Engine | ADR-0005 |
| NF-51 | Erfüllt | `scripts/check-licenses.mjs`, CI | CI |
| NF-52 | Erfüllt | MIT | ADR-0005 |
| NF-60 | Erfüllt | 91,95 % Zeilen / 85,7 % Zweige in den Kernpaketen | `pnpm test:cov` |
| NF-61 | Erfüllt | ESLint + Prettier + svelte-check in CI | CI |
| NF-62 | Erfüllt | ADR-0001…0009, `docs/entwicklerhandbuch.md` | – |

## Abnahmekriterien 10.3

| Kriterium | Status | Nachweis |
| --- | --- | --- |
| Alle MUSS-Anforderungen umgesetzt und getestet | Teilweise | siehe Tabellen oben; Lücken: PR-04 (Legende), TX-06 (`if/endif`), NF-03/05/42/33/40 |
| Round-Trip 100 % des Korpus | Erfüllt | `test/unit/corpus.test.ts` |
| Property-Test 10 000 Läufe | Erfüllt | `test/unit/property.test.ts` |
| Ablauf A | Teilweise | E2E `acceptance.spec.ts`: Teilnehmer, 5 Nachrichten, loop-Fragment, Nachricht hinein ziehen. **Nicht automatisiert:** Speichern in Datei und Gleichheit mit Java-PlantUML |
| Ablauf B | Erfüllt (mit Einschränkung) | E2E: Kommentare und `!include` bleiben, nur betroffene Zeilen ändern sich; die Beziehung wird per Befehl umgehängt, nicht per Maus |
| Ablauf C | Erfüllt | E2E: Text, Eigenschaften, drei Undo-Schritte → exakter Ausgangstext |
| Ablauf D | Erfüllt | E2E: veraltete Grafik, Banner, Unterstreichung, Korrektur |
| NF-01…NF-05 | Teilweise | NF-01/02/04 erfüllt, NF-03 nicht gemessen, NF-05 knapp verfehlt (ADR-0003) |
| Offline als PWA | Erfüllt | E2E „Offline“ |
| Keine Netzwerkanfragen mit Diagramminhalt | Erfüllt | E2E „Datenschutz“ |

Beim Schreiben der Abnahmetests gefundene und behobene Fehler: Leertaste ging im Texteditor verloren (Pan-Handler);
nach grafischen Aktionen stahl der Texteditor den Fokus; die Beschriftung neuer Nachrichten wurde nicht inline
bearbeitet (SQ-03); die „leere“ Sequenzvorlage war nicht renderbar; Dateien mit lokalem `!include` waren nicht darstellbar.
