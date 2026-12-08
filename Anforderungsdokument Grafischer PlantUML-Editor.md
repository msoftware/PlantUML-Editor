# Anforderungsdokument: Grafischer PlantUML-Editor

Stand: Dec 7, 2026 · Autor: @Michael Jentsch

## 1. Zweck und Ziel

Zu bauen ist ein browserbasierter, grafischer Editor für PlantUML-Diagramme, bedienbar per Drag-and-drop ähnlich wie [draw.io](https://github.com/jgraph/drawio). Das Speicherformat ist ausschließlich PlantUML-Text (`.puml`). Grafische Bearbeitung und Bearbeitung im Texteditor sind gleichwertig und jederzeit wechselseitig möglich.

### 1.1 Problem

PlantUML ist textbasiert. Das ist ideal für Versionierung und Code-Reviews, aber mühsam für Einsteiger, für schnelles Skizzieren und für strukturelle Umbauten (Elemente umsortieren, Verbindungen umhängen). Bestehende grafische Tools wie draw\.io erzeugen dagegen ein eigenes Format, das sich nicht sinnvoll im Texteditor pflegen lässt.

### 1.2 Ziele

* Diagramme ohne Kenntnis der PlantUML-Syntax erstellen und ändern können.
* Jede grafische Änderung erzeugt sauberen, lesbaren, minimal veränderten PlantUML-Text.
* Jede Textänderung ist sofort in der Grafik sichtbar und wieder grafisch bearbeitbar.
* Handgeschriebener PlantUML-Code wird beim grafischen Bearbeiten nicht zerstört (Kommentare, Formatierung, nicht unterstützte Konstrukte bleiben erhalten).
* Die Ausgabe ist mit dem offiziellen PlantUML-Renderer kompatibel.

### 1.3 Zielgruppe

* Softwareentwickler und Architekten, die Diagramme im Repository neben dem Code pflegen.
* Business-Analysten und Product Owner ohne PlantUML-Kenntnisse.
* Teams, die Diagramme in Code-Reviews (Git-Diffs) prüfen.

### 1.4 Abgrenzung (Nicht-Ziele)

* Kein freies Positionieren auf Pixelkoordinaten. PlantUML berechnet das Layout selbst; der Editor ändert Struktur, Reihenfolge, Beziehungen und Layout-Hinweise, nicht Koordinaten.
* Kein eigenes Speicherformat. Zusätzliche Editor-Metadaten werden, wenn überhaupt nötig, als PlantUML-Kommentare im Text abgelegt.
* Keine Unterstützung aller PlantUML-Diagrammtypen in Version 1 (siehe Abschnitt 4).
* Kein Ersatz für einen vollwertigen PlantUML-Präprozessor-Debugger.
* Keine Echtzeit-Mehrbenutzerbearbeitung in Version 1.

### 1.5 Begriffe

| Begriff             | Bedeutung                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Quelltext           | Der PlantUML-Text zwischen `@startuml` und `@enduml`; einzige persistente Wahrheit.                                        |
| CST                 | Concrete Syntax Tree: Syntaxbaum, der jedes Zeichen des Quelltexts inklusive Leerraum und Kommentaren abbildet.            |
| Semantisches Modell | Aus dem CST abgeleitetes Modell der Diagrammelemente (Teilnehmer, Klassen, Kanten …) mit Verweis auf die Quelltextstellen. |
| Edit-Operation      | Eine grafische Aktion (z. B. „Nachricht verschieben“), die in eine minimale Textänderung übersetzt wird.                   |
| Opaker Block        | Quelltext, den der Editor nicht versteht; er wird unverändert erhalten und grafisch nur als Platzhalter angezeigt.         |
| Round-Trip          | Text → Modell → Text ohne ungewollte Veränderung.                                                                          |
| MUSS / SOLL / KANN  | Priorität einer Anforderung: zwingend für Version 1 / wichtig, aber verschiebbar / optional.                               |

## 2. Leitprinzipien und Grundsatzentscheidungen

Diese Prinzipien haben Vorrang vor allen Einzelanforderungen. Bei Konflikten gilt die Reihenfolge der Liste.

1. **Text ist die einzige Wahrheit (Single Source of Truth).** Der Editor hält intern den Quelltext als primären Zustand. Das semantische Modell und die Grafik werden daraus abgeleitet. Es gibt keinen Zustand, der nur in der Grafik existiert.
2. **Grafische Änderungen sind Text-Patches.** Jede grafische Aktion wird in eine Folge minimaler Textänderungen (Einfügen, Löschen, Ersetzen an definierten Positionen) übersetzt. Der Editor generiert den Quelltext niemals komplett neu.
3. **Nichts geht verloren.** Kommentare, Leerzeilen, Einrückung, Schreibweisen (z. B. `->` vs. `-->`), Präprozessor-Anweisungen und unbekannte Konstrukte bleiben byte-genau erhalten, solange der Nutzer sie nicht selbst ändert.
4. **PlantUML bestimmt das Layout.** Die Darstellung entspricht dem, was der offizielle PlantUML-Renderer erzeugt. Drag-and-drop ändert Struktur (Reihenfolge, Zugehörigkeit, Verbindungen) und Layout-Hinweise (z. B. Pfeilrichtung `-up->`, `together`, versteckte Kanten), keine Koordinaten.
5. **Graceful Degradation.** Was der Editor nicht versteht, zeigt er trotzdem an (gerendert durch PlantUML) und markiert es als nur textuell bearbeitbar. Ein Diagramm wird nie wegen eines unbekannten Konstrukts abgelehnt.
6. **Lokal und privat.** Rendering und Parsing laufen standardmäßig vollständig im Browser. Es werden keine Diagramminhalte an Server Dritter gesendet.
7. **Git-freundlich.** Eine grafische Änderung erzeugt den kleinstmöglichen Diff. Formatierung des restlichen Dokuments wird nicht angefasst.

### 2.1 Konsequenz für „Drag-and-drop“

Da PlantUML das Layout berechnet, bedeutet Drag-and-drop in diesem Editor:

| Geste                                                                                           | Wirkung im Quelltext                                                                                            |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Element aus der Palette auf die Zeichenfläche ziehen                                            | Neue Deklarationszeile an sinnvoller Stelle einfügen                                                            |
| Element in einen Container ziehen (Paket, Box, Zustand, Fragment)                               | Zeile in den Block des Containers verschieben                                                                   |
| Element innerhalb einer geordneten Folge verschieben (Nachricht, Aktivitätsschritt, Teilnehmer) | Zeilenreihenfolge ändern                                                                                        |
| Verbindung von Element A nach B ziehen                                                          | Beziehungszeile `A --> B` einfügen                                                                              |
| Verbindungsende auf anderes Element ziehen                                                      | Bezeichner in der Beziehungszeile ersetzen                                                                      |
| Element relativ zu einem anderen „oberhalb/links“ ablegen (wo der Diagrammtyp es zulässt)       | Richtungshinweis in der Kante setzen (`-up->`, `-left->`) oder versteckte Kante ergänzen; Option, nicht Pflicht |

Der Nutzer muss jederzeit erkennen, dass er Struktur und nicht Pixel verschiebt: Drop-Zonen und Einfügemarken zeigen während des Ziehens, wo das Element im Ablauf landen wird.

### 2.2 Bewusst getroffene Entscheidungen

| Entscheidung       | Gewählt                                             | Verworfen                                     | Begründung                                        |
| ------------------ | --------------------------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| Speicherformat     | Reiner PlantUML-Text                                | Eigenes JSON/XML-Format mit Export            | Kompatibilität mit bestehenden Repos und Tools    |
| Änderungsstrategie | Text-Patching auf CST                               | Modell → Text neu generieren (Pretty Printer) | Erhalt von Formatierung, minimale Diffs           |
| Rendering          | Offizielle PlantUML-Engine im Browser (TeaVM-Build) | Eigener Nachbau-Renderer                      | Darstellungstreue, geringerer Pflegeaufwand       |
| Positionierung     | Strukturell + Layout-Hinweise                       | Freie Koordinaten                             | PlantUML unterstützt keine absoluten Positionen   |
| Laufzeitumgebung   | Browser, ohne Backend lauffähig                     | Server-Rendering als Pflicht                  | Datenschutz, Offline-Fähigkeit, einfacher Betrieb |

## 3. Systemarchitektur

Der Editor ist eine reine Client-Anwendung in TypeScript. Jede Änderung, egal ob aus dem Texteditor oder aus der Grafik, läuft durch dieselbe Pipeline: Quelltext ändern → parsen → Modell ableiten → rendern → Grafik und Quelltext verknüpfen.

\[embedded content: Architektur · 8 Komponenten, ein Kreislauf]

Tippen und grafische Aktionen schreiben beide nur in den Document Store; Grafik, Gliederung und Eigenschaften-Panel werden immer daraus abgeleitet.

### 3.1 Komponenten

| Komponente             | Verantwortung                                                                                                 | Wichtige Anforderungen                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document Store         | Hält den Quelltext, die Undo/Redo-Historie und den Dateizustand (Pfad, ungespeichert ja/nein).                | Einziger beschreibbarer Zustand. Alle Änderungen als Transaktionen aus Text-Edits `{from, to, insert}`.                                                                                                                                                                      |
| Lexer/Parser           | Erzeugt aus dem Quelltext einen CST mit exakten Quellpositionen für jedes Token.                              | Fehlertolerant (liefert bei Syntaxfehlern einen Teilbaum plus Fehlerknoten). Inkrementell oder schnell genug für Vollparse bei 2.000 Zeilen in < 30 ms. Ein Parser-Modul pro Diagrammtyp, gemeinsamer Kern für Kommentare, Präprozessor, `skinparam`, `@startuml`/`@enduml`. |
| Semantic Model Builder | Leitet aus dem CST ein typisiertes Modell ab (Elemente, Beziehungen, Container, Reihenfolge).                 | Jedes Modellelement hat eine stabile ID und Verweise auf seine Quelltextbereiche (Deklaration, alle Verwendungen).                                                                                                                                                           |
| Edit Engine            | Übersetzt grafische Befehle (z. B. `MoveMessage`, `ConnectElements`, `RenameElement`) in minimale Text-Edits. | Reine Funktionen: `(source, cst, model, command) → TextEdit[]`. Vollständig ohne UI testbar. Formatierungskonventionen aus dem bestehenden Text übernehmen (Einrückung, Pfeilschreibweise).                                                                                  |
| Render Service         | Rendert den Quelltext mit der offiziellen PlantUML-Engine zu SVG.                                             | Läuft außerhalb des UI-Threads (Web Worker oder isoliertes iframe). Abbrechbar, nur das Ergebnis des neuesten Auftrags wird verwendet.                                                                                                                                       |
| Mapping Layer          | Ordnet SVG-Elemente den Modellelementen und Quelltextstellen zu.                                              | Nutzt Metadaten im SVG, soweit PlantUML sie liefert; sonst Heuristiken (Textinhalt, Reihenfolge, Geometrie). Liefert Bounding-Boxes für Hit-Testing und Drop-Zonen.                                                                                                          |
| Interaction Layer      | Transparente Ebene über dem SVG für Auswahl, Hover, Griffe, Drag-Vorschau, Einfügemarken, Verbindungsziehen.  | Verändert das gerenderte SVG nicht. Diagrammtyp-spezifische Interaktionsregeln als Plug-ins.                                                                                                                                                                                 |
| Text Editor            | Quelltextbearbeitung mit Syntaxhervorhebung, Autovervollständigung, Fehleranzeige.                            | Teilt den Document Store mit der Grafik.                                                                                                                                                                                                                                     |
| UI Shell               | Menüs, Werkzeugleiste, Palette, Eigenschaften-Panel, Gliederung, Statusleiste, Dialoge.                       | Siehe Abschnitt 5.                                                                                                                                                                                                                                                           |
| Storage Adapter        | Öffnen/Speichern lokaler Dateien, Autosave-Entwürfe, Import/Export.                                           | Austauschbar (Browser, später VS-Code-Extension oder Desktop-Hülle).                                                                                                                                                                                                         |

### 3.2 Datenfluss

1. **Textänderung durch Tippen:** Document Store übernimmt die Änderung → Parser (sofort) → Modell → Gliederung und Eigenschaften-Panel aktualisieren → Render Service (entprellt, Standard 150 ms) → Mapping → Overlay.
2. **Grafische Aktion:** Interaction Layer erzeugt einen Befehl → Edit Engine erzeugt Text-Edits → Document Store wendet sie als eine Transaktion an (ein Undo-Schritt) → weiter wie Punkt 1, jedoch ohne Entprellung.
3. **Während des Renderns** bleibt die letzte gültige Grafik sichtbar. Eine dezente Anzeige signalisiert „aktualisiere“. Bei Drag-Aktionen zeigt das Overlay sofort eine Vorschau (Geisterbild, Einfügemarke), bevor das neue SVG vorliegt.
4. **Render- oder Syntaxfehler:** Letzte gültige Grafik bleibt sichtbar und wird als veraltet markiert. Fehler erscheinen im Texteditor (Unterstreichung, Zeile) und in der Statusleiste.

### 3.3 Empfohlener Tech-Stack

Der Coding-Agent darf begründet abweichen; Abweichungen sind im Repository unter `docs/decisions/` als ADR zu dokumentieren.

| Bereich                      | Empfehlung                                                                                                                                                         | Hinweis                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Sprache                      | TypeScript, `strict: true`                                                                                                                                         | Kein `any` ohne Begründung im Kommentar                                                                                                |
| Build                        | Vite, pnpm-Workspace (Monorepo)                                                                                                                                    | Pakete: `core-parser`, `core-model`, `core-edit`, `renderer`, `ui`, `app-web`                                                          |
| UI-Framework                 | Svelte 5                                                                                                                                                           | Svelte 5 ist gut geeignet als UI Framework                                                                                             |
| Texteditor                   | CodeMirror 6                                                                                                                                                       | Leichtgewichtig, gute Erweiterbarkeit für Sprachmodus, Linting, Autovervollständigung                                                  |
| Parser                       | Handgeschriebener, zeilenorientierter Recursive-Descent-Parser oder Lezer-Grammatik                                                                                | PlantUML ist weitgehend zeilenbasiert; Fehlertoleranz ist wichtiger als Eleganz                                                        |
| Rendering                    | [`@plantuml/core`](https://cdn.jsdelivr.net/npm/@plantuml/core@1.2026.6/README.md) (PlantUML per TeaVM nach JavaScript kompiliert) plus `viz-global.js` (Graphviz) | API: `renderToString(lines, onSuccess, onError)`. MIT-lizenziert ab Version 1.2026.6, ältere Versionen GPL. Version im Projekt pinnen. |
| State                        | Zustand, Redux Toolkit oder Svelte Stores                                                                                                                          | Der Document Store bleibt die einzige Quelle                                                                                           |
| Tests                        | Vitest (Unit), Playwright (E2E), Snapshot-Tests für Text-Edits                                                                                                     | Siehe Abschnitt 10                                                                                                                     |
| Optionaler Fallback-Renderer | Konfigurierbarer PlantUML-Server (selbst gehostet, z. B. Docker-Image `plantuml/plantuml-server`)                                                                  | Nur auf ausdrücklichen Wunsch des Betreibers, standardmäßig aus                                                                        |

## 4. Unterstützte Diagrammtypen

Version 1 unterstützt Sequenz- und Klassendiagramme vollständig grafisch. Alle übrigen Diagrammtypen, die PlantUML rendern kann, werden angezeigt und sind im Texteditor bearbeitbar (Modus „nur Vorschau“).

| Phase   | Diagrammtyp                                                             | Grafische Bearbeitung          | Begründung                                                                                         |
| ------- | ----------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| 1 (MVP) | Sequenzdiagramm                                                         | Vollständig                    | Häufigster PlantUML-Typ; Layout ist eine lineare Abfolge und damit gut per Drag-and-drop steuerbar |
| 1 (MVP) | Klassendiagramm                                                         | Vollständig                    | Zweithäufigster Typ; deckt Graph-Layouts mit Containern (Pakete) ab                                |
| 2       | Use-Case-Diagramm                                                       | Vollständig                    | Nutzt dieselbe Graph-Infrastruktur wie Klassendiagramme                                            |
| 2       | Komponenten- und Deployment-Diagramm                                    | Vollständig                    | Ebenfalls Graph mit Containern                                                                     |
| 2       | Aktivitätsdiagramm (neue Syntax)                                        | Vollständig                    | Blockstruktur (if/while/fork) ähnlich den Fragmenten im Sequenzdiagramm                            |
| 3       | Zustandsdiagramm                                                        | Vollständig                    | Verschachtelte Zustände, Graph                                                                     |
| 3       | Objekt-, ER- (IE) Diagramm                                              | Vollständig                    | Varianten des Klassendiagramms                                                                     |
| nie     | Mindmap, WBS, Gantt, Timing, JSON/YAML, Archimate, C4 über stdlib u. a. | Nur Vorschau, Text-Bearbeitung | Wird nicht benötigt                                                                                |
| nie     | Aktivitätsdiagramm alte Syntax                                          | Nur Vorschau                   | Veraltet                                                                                           |

### 4.1 Erkennung des Diagrammtyps

* **MUSS:** Der Typ wird aus dem Inhalt erkannt (Schlüsselwörter, Pfeilformen, explizite Blöcke wie `@startmindmap`). Bei mehrdeutigen Inhalten gilt die Logik der PlantUML-Engine; der Editor zeigt den erkannten Typ in der Statusleiste an.
* **MUSS:** Eine Datei kann mehrere Diagramme enthalten (mehrere `@startuml … @enduml`-Blöcke). Der Editor zeigt eine Auswahl (Tabs oder Liste) und bearbeitet jeweils ein Diagramm.
* **SOLL:** Beim Anlegen eines neuen Diagramms wählt der Nutzer den Typ aus einer Vorlagenliste.

### 4.2 Erweiterbarkeit

* **MUSS:** Jeder Diagrammtyp ist ein eigenes Modul mit klarer Schnittstelle: `parse`, `buildModel`, `commands` (Edit-Operationen), `palette` (Elementvorlagen), `interactionRules` (erlaubte Drops und Verbindungen), `propertySchema` (Felder im Eigenschaften-Panel).
* **MUSS:** Ein neuer Diagrammtyp lässt sich hinzufügen, ohne den Kern zu ändern.

## 5. Funktionale Anforderungen: Benutzeroberfläche

Die Oberfläche orientiert sich an draw\.io: Palette links, Zeichenfläche in der Mitte, Eigenschaften rechts. Zusätzlich gibt es einen gleichberechtigten Texteditor, der neben oder unter der Zeichenfläche angezeigt wird. Der Texteditor kann optional eingeblendet und ausgeblendet werden. So dass man bei einem ausgeblendeten Texteditor eine größere Zeichenfläche hat.

### 5.1 Layout der Anwendung

| ID    | Anforderung                                                                                                                                                                   | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| UI-01 | Bereiche: Menüleiste, Werkzeugleiste, Palette (links), Zeichenfläche (Mitte), Eigenschaften-Panel (rechts), Texteditor, Gliederung (Baum der Diagrammelemente), Statusleiste. | MUSS |
| UI-02 | Ansichtsmodi: „Nur Grafik“, „Nur Text“, „Geteilt“ (nebeneinander oder untereinander). Umschalten per Werkzeugleiste und Tastenkürzel.                                         | MUSS |
| UI-03 | Alle Panels sind in der Größe veränderbar und ein-/ausklappbar. Der Zustand wird lokal gespeichert.                                                                           | MUSS |
| UI-04 | Statusleiste zeigt: erkannten Diagrammtyp, Parser-/Renderstatus, Anzahl Fehler, Cursorposition, PlantUML-Version, Zoomstufe.                                                  | MUSS |
| UI-05 | Helles und dunkles Farbschema der Oberfläche, Standard nach Systemeinstellung.                                                                                                | SOLL |
| UI-06 | Oberflächensprache Deutsch und Englisch, alle Texte über i18n-Schlüssel.                                                                                                      | SOLL |
| UI-07 | Minimale Fensterbreite 1024 px; Tablet-Bedienung (Touch, Pinch-Zoom) ist erwünscht, Smartphone nicht erforderlich.                                                            | SOLL |

### 5.2 Zeichenfläche

| ID    | Anforderung                                                                                                                                                                                                                | Prio |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| CV-01 | Zeigt das von PlantUML gerenderte SVG. Darstellung identisch zum Export.                                                                                                                                                   | MUSS |
| CV-02 | Zoom: Strg/Cmd + Mausrad, Pinch, Buttons, „An Fenster anpassen“, „100 %“. Bereich 10 % bis 800 %.                                                                                                                          | MUSS |
| CV-03 | Verschieben der Ansicht: Leertaste + Ziehen, mittlere Maustaste, Scrollen.                                                                                                                                                 | MUSS |
| CV-04 | Hover hebt das Element unter dem Mauszeiger hervor (Umriss), inklusive Kanten mit großzügiger Trefferfläche (mind. 8 px).                                                                                                  | MUSS |
| CV-05 | Auswahl per Klick; Mehrfachauswahl per Umschalt-/Strg-Klick und Auswahlrechteck. Ausgewählte Elemente sind deutlich markiert.                                                                                              | MUSS |
| CV-06 | Doppelklick auf ein Element oder eine Beschriftung öffnet eine Inline-Bearbeitung direkt über der Grafik. Enter bestätigt, Esc bricht ab. Mehrzeilige Texte mit Umschalt+Enter.                                            | MUSS |
| CV-07 | Kontextmenü pro Element mit typischen Aktionen (Umbenennen, Löschen, Duplizieren, Notiz hinzufügen, In Container verschieben, Im Text anzeigen, Typ ändern).                                                               | MUSS |
| CV-08 | Schnellverbinden wie in draw\.io: Beim Hover erscheinen Verbindungsgriffe. Ziehen vom Griff auf ein anderes Element erzeugt eine Beziehung; Loslassen auf leerer Fläche öffnet ein Menü „neues Element verbunden anlegen“. | MUSS |
| CV-09 | Während eines Drag zeigt die Fläche gültige Drop-Ziele (Container hervorgehoben, Einfügemarke zwischen Elementen einer Abfolge) und ein Verbotszeichen an ungültigen Stellen.                                              | MUSS |
| CV-10 | Esc bricht jeden laufenden Drag ab, ohne den Quelltext zu ändern.                                                                                                                                                          | MUSS |
| CV-11 | Opake Blöcke (nicht unterstützte Konstrukte) sind sichtbar, aber nicht ziehbar. Ein Hinweis-Tooltip erklärt „Nur im Text bearbeitbar“.                                                                                     | MUSS |
| CV-12 | Elemente können per Tastatur ausgewählt (Tab / Umschalt+Tab) und in geordneten Abfolgen per Alt+Pfeiltaste verschoben werden.                                                                                              | SOLL |
| CV-13 | Minikarte zur Navigation in großen Diagrammen.                                                                                                                                                                             | KANN |

### 5.3 Palette

| ID    | Anforderung                                                                                                                                   | Prio |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| PL-01 | Die Palette zeigt die Elemente des aktuellen Diagrammtyps in Gruppen (z. B. Sequenz: Teilnehmer, Nachrichten, Fragmente, Notizen, Sonstiges). | MUSS |
| PL-02 | Jedes Element hat ein Symbol in PlantUML-Optik und einen Tooltip mit dem erzeugten Quelltext.                                                 | MUSS |
| PL-03 | Hinzufügen per Drag auf die Zeichenfläche oder per Klick (Einfügen nach der aktuellen Auswahl bzw. am Ende).                                  | MUSS |
| PL-04 | Suchfeld über der Palette filtert die Elemente.                                                                                               | SOLL |
| PL-05 | Eigene Snippets: Der Nutzer kann markierten Quelltext oder eine Auswahl als wiederverwendbares Palettenelement speichern.                     | KANN |

### 5.4 Eigenschaften-Panel

| ID    | Anforderung                                                                                                                                                                                   | Prio |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| PR-01 | Zeigt die Eigenschaften der Auswahl als Formular (Name, Alias, Anzeigetext, Stereotyp, Farbe, Pfeilart, Linienstil, Richtungshinweis …), generiert aus dem `propertySchema` des Diagrammtyps. | MUSS |
| PR-02 | Jede Änderung im Formular wird sofort als Text-Edit angewendet (ein Undo-Schritt pro abgeschlossener Eingabe, nicht pro Tastendruck).                                                         | MUSS |
| PR-03 | Bei Mehrfachauswahl werden gemeinsame Eigenschaften gemeinsam bearbeitet; unterschiedliche Werte werden als „gemischt“ angezeigt.                                                             | SOLL |
| PR-04 | Ohne Auswahl zeigt das Panel Diagrammeigenschaften: Titel, Kopf-/Fußzeile, Legende, `!theme`, wichtige `skinparam`-Werte, `autonumber` (Sequenz), `hide empty members` (Klasse).              | MUSS |
| PR-05 | Ein Link „Im Text anzeigen“ springt zur Deklarationszeile im Texteditor.                                                                                                                      | MUSS |
| PR-06 | Farbauswahl mit PlantUML-Farbnamen und Hex-Werten.                                                                                                                                            | SOLL |

### 5.5 Texteditor

| ID    | Anforderung                                                                                                       | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| TX-01 | Syntaxhervorhebung für PlantUML (Schlüsselwörter, Pfeile, Zeichenketten, Kommentare, Präprozessor).               | MUSS |
| TX-02 | Fehlerdiagnose: Parser- und Renderfehler werden unterstrichen und in einer Problemliste angezeigt.                | MUSS |
| TX-03 | Autovervollständigung für Schlüsselwörter, bereits deklarierte Bezeichner, Farbnamen, `skinparam`-Namen.          | MUSS |
| TX-04 | Zur Deklaration springen (Strg/Cmd+Klick auf Bezeichner).                                                         | SOLL |
| TX-05 | Symbol umbenennen (F2): ändert Deklaration und alle Verwendungen in einem Schritt, auch aus der Grafik auslösbar. | MUSS |
| TX-06 | Code-Faltung für Blöcke (Pakete, Fragmente, Klassenrumpf, `if`/`endif`).                                          | SOLL |
| TX-07 | Suchen und Ersetzen, Mehrfachcursor, Klammerpaare, Kommentar umschalten (Strg/Cmd+/).                             | MUSS |
| TX-08 | Formatieren des gesamten Dokuments nur als explizit ausgelöster Befehl, niemals automatisch.                      | KANN |

## 6. Funktionale Anforderungen: Synchronisation Text ↔ Grafik

Die Synchronisation ist der kritischste Teil des Produkts. Ein Fehler hier zerstört Nutzerdaten; deshalb gelten die folgenden Regeln ausnahmslos.

### 6.1 Verlustfreies Parsen

| ID    | Anforderung                                                                                                                                                                                                                       | Prio |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| SY-01 | Der CST ist verlustfrei: Das Zusammensetzen aller Tokens ergibt exakt den Originaltext (inklusive Leerraum, Kommentaren, Zeilenenden LF/CRLF, BOM).                                                                               | MUSS |
| SY-02 | Der Parser ist fehlertolerant. Unbekannte oder fehlerhafte Zeilen werden als `Unknown`- bzw. `Error`-Knoten aufgenommen; der Rest des Dokuments wird normal geparst.                                                              | MUSS |
| SY-03 | Unbekannte Konstrukte (z. B. `!procedure`, `!include`, Makroaufrufe, Variablen, seltene Schlüsselwörter) werden als opake Blöcke behandelt und niemals verändert, verschoben oder gelöscht, außer der Nutzer löscht sie explizit. | MUSS |
| SY-04 | Mehrzeilige Konstrukte (Notizen über mehrere Zeilen, Klassenrümpfe, Fragmente, Blöcke mit `{ }`) werden als Einheit erkannt.                                                                                                      | MUSS |

### 6.2 Grafik → Text (Edit-Operationen)

| ID    | Anforderung                                                                                                                                                                                                                                                                                                                                                                               | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| SY-10 | Jede grafische Aktion erzeugt eine minimale Menge von Text-Edits. Zeilen, die die Aktion fachlich nicht betrifft, bleiben byte-genau unverändert.                                                                                                                                                                                                                                         | MUSS |
| SY-11 | Stil-Erkennung: Neue Zeilen übernehmen die im Dokument vorherrschende Einrückung (Leerzeichen/Tabs, Breite), die Schreibweise von Pfeilen (mit/ohne Leerzeichen um den Pfeil), Anführungszeichen-Stil und das Zeilenende. Ohne Vorbild gelten Standardwerte: 2 Leerzeichen, Leerzeichen um Pfeile, LF.                                                                                    | MUSS |
| SY-12 | Einfügeort-Regeln je Elementart sind deterministisch und dokumentiert. Standard: Deklarationen nach der letzten Deklaration gleicher Art im selben Container; Beziehungen nach der letzten Beziehung im selben Container; ist keine vorhanden, vor `@enduml` bzw. vor der schließenden Klammer des Containers. Bei geordneten Abfolgen (Nachrichten, Aktivitäten) gilt die Drop-Position. | MUSS |
| SY-13 | Bezeichner für neue Elemente sind eindeutig und lesbar (`Klasse1`, `Klasse2`, …). Namen mit Leerzeichen oder Sonderzeichen erhalten automatisch Anführungszeichen und einen Alias (`participant "Order Service" as OrderService`).                                                                                                                                                        | MUSS |
| SY-14 | Implizit deklarierte Elemente (nur durch Verwendung entstanden, z. B. `Alice -> Bob`) sind grafisch bearbeitbar. Erfordert eine Änderung eine Deklaration (z. B. Farbe, Stereotyp), wird sie automatisch an passender Stelle eingefügt.                                                                                                                                                   | MUSS |
| SY-15 | Umbenennen ändert die Deklaration und alle Verwendungen. Wurde das Element über einen Alias referenziert, ändert „Anzeigename ändern“ nur den Anzeigetext, „Bezeichner ändern“ den Alias an allen Stellen.                                                                                                                                                                                | MUSS |
| SY-16 | Löschen eines Elements entfernt seine Deklaration und alle davon abhängigen Zeilen (Beziehungen, angehängte Notizen, Nachrichten). Vor dem Löschen von mehr als einer Zeile zeigt ein Hinweis die Anzahl der betroffenen Zeilen; der Hinweis ist abschaltbar. Kommentare direkt über einer gelöschten Zeile werden mitgelöscht, sonstige Kommentare bleiben.                              | MUSS |
| SY-17 | Verschieben in einen Container verschiebt die Deklarationszeile(n) in den Containerblock und passt die Einrückung an. Beziehungen bleiben an ihrer Stelle, sofern PlantUML sie dort weiterhin korrekt auflöst.                                                                                                                                                                            | MUSS |
| SY-18 | Kopieren/Einfügen kopiert den Quelltext der Auswahl (inkl. Beziehungen zwischen ausgewählten Elementen). Beim Einfügen werden kollidierende Bezeichner automatisch umbenannt. Die Zwischenablage enthält zusätzlich reinen PlantUML-Text, damit Einfügen in andere Editoren funktioniert.                                                                                                 | MUSS |
| SY-19 | Nach jeder Edit-Operation wird der neue Text erneut geparst. Ergibt sich ein Parserfehler an einer Stelle, die vorher fehlerfrei war, wird die Operation automatisch zurückgenommen und als interner Fehler gemeldet (Selbstschutz gegen Bugs in der Edit Engine).                                                                                                                        | MUSS |

### 6.3 Text → Grafik

| ID    | Anforderung                                                                                                                                                                                                        | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| SY-20 | Jede Textänderung aktualisiert Modell, Gliederung und Eigenschaften-Panel sofort und die Grafik nach der Entprellzeit (Standard 150 ms, konfigurierbar).                                                           | MUSS |
| SY-21 | Modellelemente behalten über Textänderungen hinweg ihre ID, solange sie identifizierbar bleiben (gleicher Bezeichner bzw. gleiche Position im Ablauf). Auswahl und aufgeklappte Zustände bleiben dadurch erhalten. | MUSS |
| SY-22 | Ergebnisse veralteter Renderaufträge werden verworfen. Es wird immer nur das Ergebnis des neuesten Textstands angezeigt.                                                                                           | MUSS |

### 6.4 Auswahl-Synchronisation

| ID    | Anforderung                                                                              | Prio |
| ----- | ---------------------------------------------------------------------------------------- | ---- |
| SY-30 | Auswahl in der Grafik markiert die zugehörigen Zeilen im Texteditor und scrollt dorthin. | MUSS |
| SY-31 | Cursor im Texteditor hebt das zugehörige Element in der Grafik hervor.                   | MUSS |
| SY-32 | Die Synchronisation ist pro Richtung abschaltbar.                                        | KANN |

### 6.5 Zuordnung SVG ↔ Modell (Mapping)

| ID    | Anforderung                                                                                                                                                                                                                                                        | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| SY-40 | Vor der Implementierung ist ein Spike durchzuführen: Welche Metadaten (Klassen, IDs, Entitätsnamen, Quellzeilen) enthält das SVG der gepinnten PlantUML-Version je Diagrammtyp? Ergebnis als ADR dokumentieren.                                                    | MUSS |
| SY-41 | Primäre Strategie: Zuordnung über Metadaten im SVG. Fallback: Heuristik über Textinhalt, Reihenfolge und Geometrie.                                                                                                                                                | MUSS |
| SY-42 | Elemente ohne sichere Zuordnung sind nicht grafisch bearbeitbar, aber sichtbar. Ein Entwicklermodus zeigt alle Zuordnungen und Lücken an.                                                                                                                          | MUSS |
| SY-43 | Reichen die SVG-Metadaten nicht aus, darf der Editor vor dem Rendern temporär Markierungen in eine Kopie des Quelltexts einfügen (z. B. Links oder IDs je Element) und sie aus dem SVG wieder auslesen. Der gespeicherte Quelltext enthält diese Markierungen nie. | SOLL |

### 6.6 Fehlerzustände

| ID    | Anforderung                                                                                                                                                                                          | Prio |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| SY-50 | Bei Syntaxfehlern bleibt die letzte gültige Grafik sichtbar und wird als veraltet gekennzeichnet (z. B. abgeblendet mit Banner „Fehler in Zeile 12“). Klick auf das Banner springt zur Fehlerstelle. | MUSS |
| SY-51 | Grafische Bearbeitung ist nur für Elemente möglich, deren Quelltextbereich und Container fehlerfrei geparst wurden. Andernfalls ist die Zeichenfläche schreibgeschützt, bis der Fehler behoben ist.  | MUSS |
| SY-52 | Fehlermeldungen der PlantUML-Engine werden mit Zeilennummer an den Texteditor durchgereicht.                                                                                                         | MUSS |

### 6.7 Undo/Redo

| ID    | Anforderung                                                                                                                                     | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| SY-60 | Eine gemeinsame Historie für Text- und Grafikänderungen. Eine grafische Aktion ist genau ein Undo-Schritt, auch wenn sie mehrere Zeilen ändert. | MUSS |
| SY-61 | Undo stellt auch die Auswahl wieder her, die vor der Aktion bestand.                                                                            | SOLL |
| SY-62 | Historie mit mindestens 200 Schritten; sie bleibt beim Umschalten der Ansichtsmodi erhalten.                                                    | MUSS |

### 6.8 Präprozessor und Includes

| ID    | Anforderung                                                                                                                                                                    | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| SY-70 | `!include` der PlantUML-Standardbibliothek (`<C4/C4_Container>` u. ä.) wird beim Rendern aufgelöst.                                                                            | MUSS |
| SY-71 | Lokale Includes werden aufgelöst, wenn der Editor Zugriff auf den Ordner hat (File System Access API oder Host-Umgebung). Sonst erscheint ein Hinweis mit der fehlenden Datei. | SOLL |
| SY-72 | Elemente, die durch Makros oder Includes entstehen, werden angezeigt, sind aber nur im Text bearbeitbar.                                                                       | MUSS |
| SY-73 | Externe Dateiänderungen (Datei wurde außerhalb geändert) werden erkannt; der Nutzer wählt zwischen Neu laden und Behalten.                                                     | SOLL |

## 7. Diagrammtyp-spezifische Anforderungen

Sequenz- und Klassendiagramm sind für Version 1 vollständig zu spezifizieren und umzusetzen. Für die Typen der Phasen 2 und 3 sind hier die Kernoperationen festgelegt; Details werden vor Beginn der jeweiligen Phase ergänzt.

### 7.1 Sequenzdiagramm (Phase 1)

**Unterstützte Elemente**

* Teilnehmer: `participant`, `actor`, `boundary`, `control`, `entity`, `database`, `collections`, `queue`, jeweils mit Anzeigename, Alias, Stereotyp, Farbe, `order`.
* Nachrichten: synchron `->`, asynchron `->>`, Antwort `-->`, Selbstaufruf, Pfeilvarianten (`-x`, `o->`, `<->`, Farbangabe `-[#red]>`), eingehende/ausgehende Nachrichten (`[->`, `->]`), Beschriftung.
* Lebenslinien: `activate`, `deactivate`, `destroy`, `create`, Kurzformen `++`, `--`, `**`, `!!`.
* Fragmente: `alt`/`else`, `opt`, `loop`, `par`, `break`, `critical`, `group`, jeweils mit Bedingungstext; verschachtelbar.
* Notizen: `note left/right of`, `note over A, B`, `hnote`, `rnote`, ein- und mehrzeilig.
* Sonstiges: `ref over`, Trenner `== Abschnitt ==`, Verzögerung `...`, Abstand `|||`, `autonumber`, `box … end box`, `title`, `header`, `footer`, `legend`.

**Interaktionen**

| ID    | Geste                                                                                                       | Ergebnis im Quelltext                                                                                         | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- |
| SQ-01 | Teilnehmer aus Palette ablegen                                                                              | Neue Deklarationszeile; horizontale Drop-Position bestimmt die Reihenfolge unter den Deklarationen            | MUSS |
| SQ-02 | Teilnehmerkopf horizontal ziehen                                                                            | Deklarationszeilen umsortieren; fehlt eine Deklaration (implizit), wird sie eingefügt                         | MUSS |
| SQ-03 | Von Lebenslinie A zu Lebenslinie B ziehen                                                                   | Neue Nachricht `A -> B : ` an der vertikalen Position; Inline-Bearbeitung der Beschriftung öffnet sich sofort | MUSS |
| SQ-04 | Nachricht vertikal ziehen                                                                                   | Nachrichtenzeile an die neue Position verschieben, auch in ein Fragment hinein oder heraus                    | MUSS |
| SQ-05 | Pfeilende auf andere Lebenslinie ziehen                                                                     | Bezeichner in der Nachrichtenzeile ersetzen                                                                   | MUSS |
| SQ-06 | Mehrere Nachrichten markieren, dann Fragment aus Palette darauf ziehen oder Kontextmenü „Umschließen mit …“ | `alt`/`loop`/… vor der ersten und `end` nach der letzten markierten Zeile; Inhalt wird eingerückt             | MUSS |
| SQ-07 | Fragment auflösen                                                                                           | Kopf- und `end`-Zeile entfernen, Inhalt ausrücken                                                             | MUSS |
| SQ-08 | `else`-Zweig hinzufügen                                                                                     | `else`-Zeile an der Drop-Position innerhalb von `alt`                                                         | MUSS |
| SQ-09 | Aktivierungsbalken per Kontextmenü an einer Nachricht ein-/ausschalten                                      | `activate`/`deactivate`-Zeilen bzw. `++`/`--` (bestehenden Stil übernehmen)                                   | SOLL |
| SQ-10 | Notiz an Nachricht oder Teilnehmer hängen                                                                   | Notizzeile(n) direkt nach der Nachricht bzw. an der Drop-Position                                             | MUSS |
| SQ-11 | Pfeilart im Eigenschaften-Panel ändern                                                                      | Nur den Pfeil-Token ersetzen                                                                                  | MUSS |

**Beispiel SQ-04** (Nachricht „prüfen“ wird in die Schleife gezogen; nur zwei Zeilen ändern sich):

```
' vorher
Alice -> Bob : prüfen
loop 3x
  Bob -> DB : lesen
end

' nachher
loop 3x
  Alice -> Bob : prüfen
  Bob -> DB : lesen
end
```

### 7.2 Klassendiagramm (Phase 1)

**Unterstützte Elemente**

* Klassifizierer: `class`, `abstract class`, `interface`, `enum`, `annotation`, `entity`, `struct`, `record`, `exception`, `protocol`, mit Stereotyp, Generics, Farbe, Sichtbarkeit.
* Mitglieder: Attribute und Methoden mit Sichtbarkeit (`+ - # ~`), `{static}`, `{abstract}`, Trennlinien (`--`, `..`, `==`, `__ Titel __`).
* Beziehungen: Vererbung `<|--`, Realisierung `<|..`, Komposition `*--`, Aggregation `o--`, Assoziation `--`, gerichtet `-->`, Abhängigkeit `..>`, mit Beschriftung, Multiplizitäten (`"1" -- "*"`), Rollen, Richtungshinweis (`-up-`, `-left-` …), Länge (`---`), `[hidden]`.
* Container: `package`, `namespace`, `together { }`, verschachtelt.
* Sonstiges: Notizen (frei, an Klasse, an Beziehung), `hide`/`show`-Anweisungen, `skinparam`, `title`, `legend`.

**Interaktionen**

| ID    | Geste                                                                                                                     | Ergebnis im Quelltext                                                                                                | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---- |
| CL-01 | Klasse aus Palette ablegen (frei oder in ein Paket)                                                                       | Deklaration `class Klasse1` im Ziel-Container                                                                        | MUSS |
| CL-02 | Klasse in ein anderes Paket ziehen                                                                                        | Deklaration (inkl. Rumpf) in den Paketblock verschieben                                                              | MUSS |
| CL-03 | Mitglied hinzufügen (Button „+“ in der Klasse oder Enter in der Inline-Bearbeitung des letzten Mitglieds)                 | Zeile im Klassenrumpf einfügen; fehlt ein Rumpf, wird `{ }` erzeugt                                                  | MUSS |
| CL-04 | Mitglied innerhalb der Klasse oder in eine andere Klasse ziehen                                                           | Mitgliedszeile verschieben                                                                                           | MUSS |
| CL-05 | Mitglied inline bearbeiten                                                                                                | Nur die Mitgliedszeile ersetzen; Eingabe wie im Text (`+ name : String`)                                             | MUSS |
| CL-06 | Schnellverbinden zwischen zwei Klassen                                                                                    | Beziehungszeile; Beziehungsart aus zuletzt verwendeter Art oder Auswahlmenü nach dem Loslassen                       | MUSS |
| CL-07 | Beziehungsart, Beschriftung, Multiplizitäten, Richtung im Eigenschaften-Panel ändern                                      | Nur die betroffenen Tokens der Beziehungszeile ersetzen                                                              | MUSS |
| CL-08 | Klasse „oberhalb/unterhalb/links/rechts“ einer verbundenen Klasse platzieren (Kontextmenü oder Drag mit Modifikatortaste) | Richtungshinweis in der verbindenden Beziehung setzen; ohne Beziehung optional versteckte Kante `A -[hidden]down- B` | SOLL |
| CL-09 | Typ ändern (z. B. Klasse → Interface)                                                                                     | Nur das Schlüsselwort ersetzen                                                                                       | MUSS |
| CL-10 | Mitglieder ein-/ausblenden pro Klasse                                                                                     | `hide Klasse1 members` bzw. Entfernen der Anweisung                                                                  | KANN |

### 7.3 Use-Case-Diagramm (Phase 2)

* Elemente: `actor`, `usecase`, `rectangle` als Systemgrenze, `package`, Beziehungen (Assoziation, `<<include>>`, `<<extend>>`, Generalisierung), Notizen, `left to right direction`.
* Kernoperationen: Elemente anlegen, in Systemgrenze ziehen, verbinden, Beziehungsstereotyp setzen, Ausrichtung umschalten.

### 7.4 Komponenten- und Deployment-Diagramm (Phase 2)

* Elemente: `component`, `interface`, `node`, `artifact`, `database`, `cloud`, `folder`, `frame`, Ports (`port`, `portin`, `portout`), verschachtelte Container.
* Kernoperationen: wie Klassendiagramm ohne Mitglieder; zusätzlich Ports an Komponenten anlegen und verbinden.

### 7.5 Aktivitätsdiagramm, neue Syntax (Phase 2)

* Elemente: `start`, `stop`, `end`, Aktion `:Text;`, `if/elseif/else/endif`, `switch/case`, `while/endwhile`, `repeat/repeat while`, `fork/fork again/end fork`, `split`, Swimlanes `|Name|`, Partitionen, Notizen, Verbinder `(A)`, `detach`, `kill`.
* Kernoperationen: Aktion in den Ablauf einfügen (Drop zwischen zwei Schritten), Schritt verschieben, Blöcke um Auswahl legen (wie SQ-06), Zweige hinzufügen, Schritt in andere Swimlane ziehen.

### 7.6 Zustandsdiagramm (Phase 3)

* Elemente: `state`, zusammengesetzte Zustände, `[*]`, Choice/Fork/Join/History, parallele Regionen (`--`, `||`), Transitionen mit Ereignis/Guard/Aktion, Notizen.
* Kernoperationen: Zustände anlegen und verschachteln, Transitionen ziehen und beschriften, Start- und Endzustand setzen.

## 8. Dateiverwaltung, Import und Export

### 8.1 Dateien

| ID    | Anforderung                                                                                                                                                 | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| FI-01 | Neue Datei aus Vorlage (je Diagrammtyp eine leere und eine Beispielvorlage).                                                                                | MUSS |
| FI-02 | Öffnen lokaler Dateien mit den Endungen `.puml`, `.plantuml`, `.pu`, `.iuml`, `.wsd`, `.txt` per Dateidialog und per Drag-and-drop der Datei ins Fenster.   | MUSS |
| FI-03 | Speichern zurück in dieselbe Datei über die File System Access API, wo verfügbar; sonst „Speichern unter“ als Download.                                     | MUSS |
| FI-04 | Zeichenkodierung UTF-8; vorhandenes BOM und Zeilenenden bleiben beim Speichern erhalten.                                                                    | MUSS |
| FI-05 | Automatisches Sichern eines Entwurfs im Browser (IndexedDB) alle 5 Sekunden nach Änderungen; Wiederherstellung nach Absturz oder versehentlichem Schließen. | MUSS |
| FI-06 | Warnung beim Schließen mit ungespeicherten Änderungen.                                                                                                      | MUSS |
| FI-07 | Mehrere Dateien gleichzeitig in Tabs.                                                                                                                       | SOLL |
| FI-08 | Ordner öffnen (Dateibaum), damit lokale `!include`-Dateien aufgelöst werden können.                                                                         | SOLL |
| FI-09 | Teilen per URL: Quelltext im PlantUML-Kodierungsformat (Deflate + PlantUML-Base64) im URL-Fragment, damit er nicht an einen Server übertragen wird.         | KANN |

### 8.2 Import

| ID    | Anforderung                                                                                                                        | Prio |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- | ---- |
| IM-01 | Quelltext aus der Zwischenablage einfügen (Text oder kodierte PlantUML-URL wie `…/plantuml/svg/SyfFKj2rKt3CoKnELR1Io4ZDoSa70000`). | MUSS |
| IM-02 | Quelltext aus einer von PlantUML erzeugten SVG- oder PNG-Datei extrahieren (eingebetteter Quelltext).                              | SOLL |
| IM-03 | PlantUML-Blöcke aus Markdown-Dateien (` ```plantuml `) erkennen und einzeln bearbeitbar machen.                                    | KANN |

### 8.3 Export

| ID    | Anforderung                                                                                 | Prio |
| ----- | ------------------------------------------------------------------------------------------- | ---- |
| EX-01 | SVG-Export; das SVG enthält den Quelltext wie bei PlantUML üblich, abschaltbar.             | MUSS |
| EX-02 | PNG-Export mit wählbarer Skalierung (1×, 2×, 3×) und transparentem oder weißem Hintergrund. | MUSS |
| EX-03 | Quelltext als `.puml` herunterladen.                                                        | MUSS |
| EX-04 | Grafik als PNG oder SVG in die Zwischenablage kopieren.                                     | SOLL |
| EX-05 | PDF-Export (eine Seite je Diagramm).                                                        | KANN |
| EX-06 | Markdown-Schnipsel (` ```plantuml ` Block) in die Zwischenablage kopieren.                  | KANN |

## 9. Nicht-funktionale Anforderungen

Messwerte gelten auf einem Referenzgerät: Laptop mit 4 Kernen, 16 GB RAM, aktueller Chrome-Browser.

### 9.1 Performance

| ID    | Anforderung                                                                                                               | Zielwert                    | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---- |
| NF-01 | Parsen und Modellaufbau für ein Diagramm mit 500 Zeilen                                                                   | < 25 ms                     | MUSS |
| NF-02 | Parsen und Modellaufbau für 2.000 Zeilen                                                                                  | < 150 ms                    | MUSS |
| NF-03 | Reaktion auf Drag-Bewegung (Overlay, Einfügemarke)                                                                        | 60 fps, kein Frame > 32 ms  | MUSS |
| NF-04 | Zeit vom Loslassen eines Drags bis zur aktualisierten Grafik bei 100 Elementen                                            | < 500 ms                    | MUSS |
| NF-05 | Tippen im Texteditor bleibt flüssig, auch während gerendert wird (Rendering blockiert den UI-Thread nicht)                | Eingabeverzögerung < 150 ms | MUSS |
| NF-06 | Kaltstart der Anwendung bis bedienbar (Rendering-Engine darf nachladen)                                                   | < 3 s                       | SOLL |
| NF-07 | Die Rendering-Engine wird erst geladen, wenn sie gebraucht wird, und anschließend per Service Worker zwischengespeichert. | –                           | MUSS |

### 9.2 Datenschutz und Sicherheit

| ID    | Anforderung                                                                                                                                                                                                                                                             | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| NF-10 | Standardmäßig verlässt kein Diagramminhalt den Browser. Kein Tracking, keine Telemetrie ohne ausdrückliche Zustimmung.                                                                                                                                                  | MUSS |
| NF-11 | Das gerenderte SVG wird vor dem Einfügen ins DOM bereinigt (z. B. mit DOMPurify): keine Skripte, keine Event-Handler-Attribute, keine `javascript:`-Links. Links aus dem Diagramm (`[[url]]`) öffnen nur nach Bestätigung in neuem Tab mit `rel="noopener noreferrer"`. | MUSS |
| NF-12 | Strikte Content Security Policy; die Anwendung funktioniert ohne `unsafe-eval`, sofern die Rendering-Engine das zulässt. Abweichungen sind im ADR zu begründen.                                                                                                         | SOLL |
| NF-13 | Includes von entfernten URLs (`!includeurl`, `!include https://…`) sind standardmäßig gesperrt und nur nach Freigabe durch den Nutzer erlaubt.                                                                                                                          | MUSS |
| NF-14 | Ein optional konfigurierter Render-Server wird nur verwendet, wenn der Betreiber ihn explizit einstellt; die Oberfläche zeigt dann sichtbar an, dass Inhalte an diesen Server gehen.                                                                                    | MUSS |

### 9.3 Zuverlässigkeit

| ID    | Anforderung                                                                                                                                      | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| NF-20 | Kein Datenverlust: Jede Edit-Operation ist rückgängig machbar; Selbstschutz nach SY-19; Autosave nach FI-05.                                     | MUSS |
| NF-21 | Ein Absturz der Rendering-Engine (Fehler, Endlosschleife) wird erkannt (Timeout 10 s), die Engine neu gestartet und der Editor bleibt bedienbar. | MUSS |
| NF-22 | Unerwartete Fehler werden abgefangen, mit Kontext lokal protokolliert und als verständliche Meldung angezeigt.                                   | MUSS |

### 9.4 Barrierefreiheit und Bedienbarkeit

| ID    | Anforderung                                                                                                                                                           | Prio |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| NF-30 | Alle Funktionen der Oberfläche (Menüs, Panels, Dialoge) sind per Tastatur erreichbar; Fokus ist sichtbar.                                                             | MUSS |
| NF-31 | WCAG 2.2 AA für die Bedienoberfläche (Kontraste, Beschriftungen, ARIA-Rollen). Die Zeichenfläche ist über Gliederung und Texteditor alternativ vollständig bedienbar. | SOLL |
| NF-32 | Tastenkürzel-Übersicht (Strg/Cmd+/ oder ?), Kürzel konfigurierbar.                                                                                                    | SOLL |
| NF-33 | Ein Erstnutzer kann ohne Anleitung ein Sequenzdiagramm mit 3 Teilnehmern und 5 Nachrichten in unter 3 Minuten erstellen (Usability-Test mit 5 Personen).              | SOLL |

### 9.5 Kompatibilität

| ID    | Anforderung                                                                                                                                                                                                        | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| NF-40 | Browser: aktuelle und vorherige Hauptversion von Chrome, Edge, Firefox, Safari.                                                                                                                                    | MUSS |
| NF-41 | Die PlantUML-Engine-Version ist gepinnt und in der Oberfläche sichtbar. Ein Update der Engine erfordert das Bestehen der gesamten Round-Trip- und Render-Testsuite.                                                | MUSS |
| NF-42 | Vom Editor erzeugter Quelltext rendert mit dem offiziellen PlantUML (Java, gleiche Version) identisch.                                                                                                             | MUSS |
| NF-43 | Die Anwendung lässt sich als statische Website ausliefern (z. B. GitHub Pages, beliebiger Webserver) und als PWA offline nutzen.                                                                                   | MUSS |
| NF-44 | Die Kernpakete (`core-parser`, `core-model`, `core-edit`) haben keine Abhängigkeit zu DOM oder UI-Framework, damit sie später in einer VS-Code-Extension oder einem Language Server wiederverwendet werden können. | MUSS |

### 9.6 Lizenz

| ID    | Anforderung                                                                                                                                                                                                                                                                                                        | Prio |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| NF-50 | PlantUML wird unter mehreren Lizenzen angeboten ([Download-Seite](https://plantuml.com/download): u. a. GPL, LGPL, Apache, EPL, MIT). Das npm-Paket `@plantuml/core` steht ab Version 1.2026.6 unter MIT, ältere Versionen unter GPL-3.0. Es ist eine MIT-Version zu verwenden und das im Lizenz-ADR festzuhalten. | MUSS |
| NF-51 | Alle Abhängigkeiten werden automatisch auf Lizenzen geprüft (z. B. `license-checker` in der CI). Copyleft-Lizenzen nur nach ausdrücklicher Freigabe.                                                                                                                                                               | MUSS |
| NF-52 | Die Lizenz des Editors selbst ist vom Auftraggeber festzulegen (offene Frage, siehe Abschnitt 12).                                                                                                                                                                                                                 | MUSS |

### 9.7 Wartbarkeit

| ID    | Anforderung                                                                                                             | Prio |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | ---- |
| NF-60 | Testabdeckung der Kernpakete mindestens 90 % Zeilen und 85 % Zweige.                                                    | MUSS |
| NF-61 | Linting (ESLint) und Formatierung (Prettier) in der CI; Build bricht bei Fehlern ab.                                    | MUSS |
| NF-62 | Architekturentscheidungen als ADRs unter `docs/decisions/`; Entwicklerdokumentation für „neuen Diagrammtyp hinzufügen“. | MUSS |

## 10. Teststrategie und Abnahmekriterien

Die Korrektheit der Text-Edits ist wichtiger als jede UI-Funktion. Die Teststrategie setzt deshalb den Schwerpunkt auf automatisierte Tests der Kernpakete ohne Browser.

### 10.1 Testarten

| Testart               | Gegenstand                                                                                                                                          | Werkzeug                               | Pflicht                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------ |
| Round-Trip-Test       | `print(parse(text)) === text` für jede Datei im Testkorpus                                                                                          | Vitest                                 | Jeder Commit                                     |
| Edit-Snapshot-Test    | Je Edit-Operation: Eingabetext + Befehl → erwarteter Ausgabetext (als Datei-Paare `*.before.puml` / `*.after.puml`)                                 | Vitest                                 | Jeder Commit                                     |
| Minimal-Diff-Test     | Je Edit-Operation: Anzahl geänderter Zeilen ≤ dokumentierte Obergrenze; unbetroffene Zeilen identisch                                               | Vitest                                 | Jeder Commit                                     |
| Property-based Test   | Zufällige Folgen von Edit-Operationen auf zufälligen Diagrammen: Text bleibt parsebar, Opake Blöcke unverändert, Undo stellt Ausgangstext exakt her | fast-check                             | Jeder Commit                                     |
| Render-Konsistenztest | Vom Editor erzeugter Text rendert mit der Browser-Engine fehlerfrei; Stichprobe gegen Java-PlantUML gleicher Version                                | Vitest + CI-Job mit Java               | Täglich                                          |
| Mapping-Test          | Für jedes Korpus-Diagramm: Anteil der Modellelemente mit SVG-Zuordnung ≥ Zielwert (Sequenz und Klasse: 100 % der unterstützten Elemente)            | Vitest + Headless-Browser              | Jeder Commit                                     |
| E2E-Test              | Benutzerabläufe aus 10.3 per Maus und Tastatur                                                                                                      | Playwright (Chromium, Firefox, WebKit) | Jeder Pull Request                               |
| Performance-Test      | Zielwerte aus 9.1                                                                                                                                   | Playwright + Benchmarks                | Jeder Pull Request (Trend), Release (Grenzwerte) |
| Barrierefreiheitstest | Automatisierte Prüfung der Oberfläche                                                                                                               | axe-core                               | Jeder Pull Request                               |

### 10.2 Testkorpus

* **MUSS:** Mindestens 300 reale und konstruierte PlantUML-Dateien im Repository unter `test/corpus/`, davon je mindestens 100 Sequenz- und Klassendiagramme.
* **MUSS:** Der Korpus enthält bewusst „unordentlichen“ Code: gemischte Einrückung, Tabs, CRLF, Kommentare an ungewöhnlichen Stellen (`'` und `/' … '/`), Präprozessor, Makros, Includes, Unicode-Namen, sehr lange Zeilen, mehrere Diagramme pro Datei, Syntaxfehler.
* **SOLL:** Beispiele aus der offiziellen PlantUML-Dokumentation werden, soweit lizenzrechtlich zulässig, als Grundlage genutzt.

### 10.3 Abnahmekriterien für Version 1

* [ ] Alle MUSS-Anforderungen der Abschnitte 5, 6, 7.1, 7.2, 8 und 9 sind umgesetzt und durch mindestens einen automatisierten Test abgedeckt (Nachverfolgbarkeit: Test-Beschreibung nennt die Anforderungs-ID).
* [ ] Round-Trip-Test besteht für 100 % des Korpus.
* [ ] Property-based Test läuft 10.000 Iterationen ohne Fehler.
* [ ] Ablauf A: Neues Sequenzdiagramm, 3 Teilnehmer aus der Palette, 5 Nachrichten per Ziehen zwischen Lebenslinien, eine Nachricht in ein neu angelegtes `loop`-Fragment verschieben, speichern. Ergebnis rendert in Java-PlantUML identisch.
* [ ] Ablauf B: Bestehende, handgeschriebene Klassendiagramm-Datei mit Kommentaren und `!include` öffnen, eine Klasse in ein anderes Paket ziehen, eine Beziehung umhängen. Der Git-Diff enthält ausschließlich die fachlich betroffenen Zeilen.
* [ ] Ablauf C: Im Texteditor eine Nachricht hinzufügen, in der Grafik auswählen, umbenennen, per Undo alle drei Schritte rückgängig machen. Text entspricht exakt dem Ausgangszustand.
* [ ] Ablauf D: Syntaxfehler eintippen. Die Grafik bleibt sichtbar und ist als veraltet markiert, der Fehler ist im Text markiert, nach Korrektur ist alles wieder bearbeitbar.
* [ ] Performance-Zielwerte NF-01 bis NF-05 sind erfüllt.
* [ ] Die Anwendung läuft offline als PWA nach einmaligem Laden.
* [ ] Keine Netzwerkanfragen mit Diagramminhalt (geprüft per E2E-Test mit Netzwerküberwachung).

## 11. Meilensteine und Umsetzungsreihenfolge

Die Umsetzung erfolgt in sieben aufeinander aufbauenden Meilensteinen. Ein Meilenstein gilt erst als abgeschlossen, wenn sein Abschlusskriterium erfüllt ist und die CI grün ist. Der Kern (Parser, Modell, Edit Engine) entsteht vor der grafischen Oberfläche, weil alle UI-Funktionen auf ihm aufbauen.

1. **M0 – Projektgerüst und Spikes**
   * Monorepo, CI (Lint, Typecheck, Tests, Build), Deployment als statische Seite.
   * Spike Rendering: `@plantuml/core` läuft im Web Worker oder isolierten iframe; Messung von Ladezeit und Renderzeit.
   * Spike Mapping (SY-40): Welche SVG-Metadaten liefert die gepinnte Version für Sequenz- und Klassendiagramme?
   * ADRs: UI-Framework, Parser-Ansatz, Render-Isolation, Mapping-Strategie, Lizenz.
   * Abschluss: Ein fest codiertes Diagramm wird im Browser ohne Server gerendert; alle ADRs liegen vor.
2. **M1 – Kern für Sequenzdiagramme (ohne UI)**
   * Gemeinsamer Parser-Kern (Kommentare, Präprozessor als opake Blöcke, `@startuml`, `skinparam`, `title` …) und Sequenz-Parser.
   * Semantisches Modell mit stabilen IDs und Quellverweisen.
   * Edit Engine mit allen Operationen aus 7.1.
   * Testkorpus Sequenz, Round-Trip-, Snapshot-, Minimal-Diff- und Property-based Tests.
   * Abschluss: Round-Trip 100 % für den Sequenz-Korpus; alle SQ-Operationen per Test abgedeckt.
3. **M2 – Editor-Grundgerüst (Text + Vorschau)**
   * UI-Shell mit Panels und Ansichtsmodi, CodeMirror-Texteditor mit PlantUML-Sprachmodus, Render-Pipeline mit Entprellung und Fehlerdarstellung.
   * Dateien öffnen/speichern, Autosave, gemeinsame Undo-Historie, Gliederung.
   * Abschluss: Der Editor ist als reiner Text-Editor mit Live-Vorschau voll nutzbar; Ablauf D aus 10.3 besteht.
4. **M3 – Grafische Bearbeitung Sequenzdiagramm**
   * Mapping Layer, Interaction Layer (Hover, Auswahl, Drag, Drop-Zonen, Schnellverbinden), Inline-Bearbeitung, Palette, Eigenschaften-Panel, Auswahl-Synchronisation.
   * Abschluss: Abläufe A und C aus 10.3 bestehen als E2E-Tests.
5. **M4 – Klassendiagramm**
   * Parser, Modell und Edit Engine für Klassendiagramme; Container (Pakete); Interaktionen aus 7.2.
   * Abschluss: Ablauf B aus 10.3 besteht; Round-Trip 100 % für den Klassen-Korpus.
6. **M5 – Härtung und Release 1.0**
   * Export, Import, PWA/Offline, Barrierefreiheit, Sicherheit (SVG-Bereinigung, CSP), Performance-Optimierung, Benutzer- und Entwicklerdokumentation.
   * Abschluss: Alle Abnahmekriterien aus 10.3 erfüllt.
7. **M6 ff. – Weitere Diagrammtypen**
   * Phase 2: Use-Case, Komponenten/Deployment, Aktivität. Phase 3: Zustand, Objekt, ER.
   * Vor jedem Typ: Detailanforderungen ergänzen (wie 7.1/7.2), Korpus erweitern, dann Kern → UI.

**Optionale spätere Ausbaustufen** (nicht Teil dieses Auftrags): VS-Code-Extension auf Basis der Kernpakete, Language Server, Echtzeit-Zusammenarbeit (z. B. Yjs auf dem Quelltext), KI-gestützte Befehle („Lege einen Retry-Loop um diese Nachrichten“).

## 12. Arbeitsanweisungen für den Coding-Agenten

Der Agent arbeitet die Meilensteine aus Abschnitt 11 der Reihe nach ab und hält sich dabei an die folgenden Regeln.

### 12.1 Vorgehen

1. Vor jedem Meilenstein einen kurzen Plan in `docs/plan/Mx.md` anlegen: Aufgaben, betroffene Anforderungs-IDs, Risiken.
2. Test-first für alle Kernpakete: Zuerst Snapshot-Testfälle (`*.before.puml` / `*.after.puml`) schreiben, dann implementieren.
3. Kleine, in sich abgeschlossene Commits mit Bezug auf die Anforderungs-ID in der Commit-Nachricht (z. B. `SQ-04: Nachricht in Fragment verschieben`).
4. Nach jedem Meilenstein: alle Tests grün, `docs/plan/Mx.md` um „Ergebnis“ und „Abweichungen“ ergänzen, Demo-Build bereitstellen.
5. Eine Nachverfolgbarkeitstabelle `docs/traceability.md` pflegen: Anforderungs-ID → Implementierungsdatei(en) → Test(s) → Status.

### 12.2 Verbindliche Regeln

* Niemals den kompletten Quelltext aus dem Modell neu erzeugen. Jede Änderung ist ein minimaler Text-Edit (Prinzip 2).
* Niemals opake Blöcke verändern (SY-03).
* Bei Unklarheit über die PlantUML-Syntax gilt das Verhalten der gepinnten PlantUML-Engine; im Zweifel per Test gegen die Engine prüfen, nicht raten.
* Keine Netzwerkaufrufe mit Diagramminhalt (NF-10). Externe Bibliotheken werden gebündelt, nicht zur Laufzeit von CDNs geladen.
* Abweichungen von diesem Dokument nur mit ADR, das Begründung und Auswirkungen beschreibt.
* Anforderungen, die sich als widersprüchlich oder nicht umsetzbar erweisen, nicht stillschweigend weglassen, sondern in `docs/open-questions.md` dokumentieren und mit der nächstbesten Lösung weiterarbeiten.

### 12.3 Erwartete Repository-Struktur

```
/
├─ apps/
│  └─ web/                  Browser-Anwendung (UI-Shell, Zusammenbau)
├─ packages/
│  ├─ core-parser/          Lexer, CST, Parser je Diagrammtyp
│  ├─ core-model/           Semantisches Modell, IDs, Quellverweise
│  ├─ core-edit/            Edit-Operationen → Text-Edits, Stil-Erkennung
│  ├─ renderer/             PlantUML-Engine im Worker, Render-Queue
│  ├─ mapping/              SVG ↔ Modell-Zuordnung
│  ├─ ui/                   Zeichenfläche, Overlay, Palette, Panels
│  └─ lang-plantuml/        CodeMirror-Sprachmodus, Autovervollständigung
├─ test/
│  ├─ corpus/               Testkorpus (*.puml)
│  └─ e2e/                  Playwright-Tests
└─ docs/
   ├─ decisions/            ADRs
   ├─ plan/                 Meilensteinpläne
   ├─ traceability.md
   └─ open-questions.md
```

### 12.4 Festlegungen 

* Version 1 ist eine reine Web-Anwendung ohne Benutzerkonten und ohne Backend.
* Nutzer arbeiten mit einzelnen Dateien oder einem lokal geöffneten Ordner; Git-Integration erfolgt außerhalb des Editors.
* Die Oberfläche ist zunächst auf Deutsch; Englisch folgt über i18n.
* Der TeaVM-Build von PlantUML deckt Sequenz- und Klassendiagramme vollständig ab; falls nicht, wird ein selbst gehosteter Render-Server als Fallback aktiviert (NF-14).
* Es wird eine vollständige Benutzerdokumentation mit Screenshots im Markdown Format erstellt und im Order docs abgelegt. 

### 12.5 Offene Fragen an den Auftraggeber

* [x] Unter welcher Lizenz soll der Editor veröffentlicht werden (Open Source oder intern)?

  Der Editor wird unter der MIT Lizenz veröffentlicht. Die Lizenz Datei spiegelt das wieder. 
* [x] Ist eine VS-Code-Extension oder Desktop-App (Electron/Tauri) zusätzlich zur Web-App gewünscht, und ab welchem Meilenstein?

  Nein. Eine Web-App reicht.
* [x] Welche Diagrammtypen sind nach Sequenz und Klasse am wichtigsten? Die Reihenfolge in Abschnitt 4 ist ein Vorschlag.

  Übernimmt die Reihenfolge aus Kapitel 4
* [x] Soll der Editor ein Firmen-Theme oder eine Firmen-Stdlib (`!include`) mitbringen?

  Nein. Ein schlichtes und praktisches Layout reicht. Es soll einen Schalter geben mit dem man in den Dark-Mode wechseln kann. 
* [x] Ist ein selbst gehosteter Render-Server als Fallback akzeptabel, oder muss alles zwingend im Browser laufen?

  Ein gehosteter Render Service ist OK. Der URL muss frei konfigurierbar sein. Ein Renderer im Browser ist nicht notwendig, aber in einer späteren Version wünschenswert. Berücksichtigte bei dem gehosteten Renderer mögliche CORS Probleme. 
* [ ] Gibt es einen vorhandenen Bestand an PlantUML-Dateien, der als Testkorpus dienen kann?

  Nein, prüfe, ob Du im Internet etwas findest oder erstelle Dir ein umfangreichen Beispiel-Datensatz für die Tests. 

## Quellen

* [jgraph/drawio auf GitHub](https://github.com/jgraph/drawio) (Vorbild für die Bedienung; Apache-2.0-Lizenz, reine Client-Anwendung)
* [@plantuml/core README](https://cdn.jsdelivr.net/npm/@plantuml/core@1.2026.6/README.md) (Browser-Engine, API, Lizenz)
* [PlantUML README: Build für den Browser mit TeaVM](https://cdn.jsdelivr.net/gh/plantuml/plantuml@master/README.md)
* [PlantUML Download und Lizenzvarianten](https://plantuml.com/download)
* [PlantUML Änderungsprotokoll](https://plantuml.com/changes)
