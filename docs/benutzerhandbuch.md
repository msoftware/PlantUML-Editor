# Benutzerhandbuch

Der PlantUML-Editor ist ein grafischer Editor für PlantUML-Diagramme im Browser. Sie können Diagramme wie in draw.io
mit der Maus bearbeiten – im Hintergrund bleibt **immer der PlantUML-Text** die Wahrheit. Jede Mausaktion ändert nur
die Zeilen, die fachlich betroffen sind. Kommentare, Einrückung und Zeilenenden bleiben erhalten, die Änderungen sind
damit in Git gut lesbar.

Alle Daten bleiben lokal im Browser. Es gibt keine Telemetrie und keine Anfragen an Dritte.
Voll grafisch bearbeitbar sind **Sequenz- und Klassendiagramme**; andere Diagrammtypen werden nur als Vorschau
dargestellt und im Texteditor bearbeitet.

## 1. Oberfläche im Überblick

![Übersicht: Palette links, Zeichenfläche, Texteditor, Eigenschaften](images/01-uebersicht-sequenz.png)

| Bereich            | Aufgabe                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Menüleiste         | Datei, Bearbeiten, Ansicht, Diagramm, Hilfe; Rückgängig/Wiederholen; Ansichtsmodus        |
| Palette (links)    | Elemente zum Einfügen; Reiter „Gliederung“ zeigt den Baum der Diagrammelemente            |
| Zeichenfläche      | Das von PlantUML berechnete Diagramm mit Hover, Auswahl, Ziehen, Verbinden                |
| Texteditor         | PlantUML-Quelltext mit Hervorhebung, Fehlerunterstreichung, Vervollständigung, Faltung    |
| Eigenschaften      | Formular für die Auswahl; ohne Auswahl die Eigenschaften des ganzen Diagramms             |
| Statusleiste       | Diagrammtyp, Render-Status, Fehleranzahl, Cursorposition, Speicherstatus, Engine-Version  |

**Ansichtsmodi:** „Nur Grafik“, „Geteilt“ (nebeneinander oder untereinander) und „Nur Text“ über die Werkzeugleiste.
Panels lassen sich per Maus oder Pfeiltasten (Fokus auf dem Teiler) in der Größe ändern und einklappen. Die Anordnung
wird lokal gespeichert. Das Farbschema folgt dem System und lässt sich mit dem Knopf ◐ umschalten.

**Vollbild:** Der Knopf mit den vier Eckpfeilen ganz rechts in der Kopfleiste schaltet den Editor in den Vollbildmodus,
vergleichbar mit F11. Ein zweiter Klick auf denselben Knopf oder **Esc** beendet ihn wieder. Wenn der Browser den
Vollbildmodus nicht erlaubt, erscheint eine Meldung. Wenn Sie stattdessen selbst F11 drücken, ändert sich der Zustand des
Knopfes nicht.

![Nur Text](images/08-nur-text.png)

## 2. Ein Diagramm anlegen

**Datei › Neu aus Vorlage …** bietet für Sequenz- und Klassendiagramme eine kleine Startvorlage und eine Beispielvorlage. Die Sequenzvorlage enthält
einen Teilnehmer, weil PlantUML ein vollständig leeres Diagramm nicht rendert.

Dateien öffnen Sie mit **Datei › Öffnen …** oder per Ziehen auf das Fenster (`.puml`, `.plantuml`, `.pu`, `.iuml`,
`.wsd`, `.txt`). In Browsern mit File System Access API (Chrome, Edge) schreibt **Speichern** zurück in dieselbe Datei;
sonst wird heruntergeladen. UTF-8, BOM und Zeilenenden bleiben erhalten.

## 3. Sequenzdiagramme grafisch bearbeiten

| Aktion                                    | So geht’s                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Teilnehmer einfügen                       | Aus der Palette auf die Fläche ziehen; die horizontale Position bestimmt die Reihenfolge        |
| Nachricht anlegen                         | Von einer Lebenslinie zu einer anderen ziehen; die Beschriftung wird sofort inline bearbeitet   |
| Nachricht verschieben                     | Nachricht senkrecht ziehen – auch in ein Fragment hinein oder heraus                             |
| Pfeilende umhängen                        | Griff am Pfeilende auf eine andere Lebenslinie ziehen                                            |
| Teilnehmer umordnen                       | Teilnehmerkopf waagerecht ziehen                                                                 |
| Fragment (alt, loop, …)                   | Aus der Palette auf eine Position ziehen, oder markierte Nachrichten per Kontextmenü umschließen |
| Fragment auflösen                         | Kontextmenü › Fragment auflösen                                                                  |
| else-/and-Zweig                           | Kontextmenü des Fragments › Zweig (else/and) hinzufügen                                          |
| Aktivierung, Notiz, Pfeilart              | Kontextmenü bzw. Eigenschaften-Panel                                                             |

![Ziehen aus der Palette mit Einfügemarke](images/03-drag-aus-palette.png)

Beim Ziehen zeigen blaue Markierungen, wo das Element landen würde. **Esc** bricht jede Geste ab, ohne den Text zu
ändern. Eine Bearbeitung ist nur möglich, solange der Text fehlerfrei und die Grafik aktuell ist.

### Auswahl und Eigenschaften

Ein Klick wählt ein Element, **Umschalt/Strg+Klick** erweitert die Auswahl, ein Gummiband wählt mehrere. Der Editor markiert
dabei die zugehörigen Textzeilen; umgekehrt hebt die Grafik das Element hervor, in dem der Textcursor steht.
Das Eigenschaften-Panel zeigt Beschriftung, Pfeilart, Teilnehmertyp, Farbe usw. und gemeinsame Werte bei Mehrfachauswahl.
Jede abgeschlossene Änderung ist **ein** Rückgängig-Schritt. „Im Text anzeigen“ springt zur Deklaration.

![Auswahl und Eigenschaften](images/02-auswahl-eigenschaften.png)

## 4. Klassendiagramme grafisch bearbeiten

| Aktion                          | So geht’s                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Klasse, Interface, Enum, Paket  | Aus der Palette auf die Fläche oder in ein Paket ziehen                                                       |
| In anderes Paket verschieben    | Klasse auf das Paket ziehen (die Deklaration samt Rumpf wandert in den Paketblock)                            |
| Mitglied hinzufügen / bearbeiten | „+“ bzw. Doppelklick; Eingabe wie im Text (`+ name : String`)                                                |
| Mitglied verschieben            | Mitgliedszeile in dieselbe oder eine andere Klasse ziehen                                                     |
| Beziehung anlegen               | Verbindungsgriff einer Klasse auf eine andere ziehen, oder Beziehung aus der Palette wählen und Klassen anklicken |
| Beziehung ändern                | Eigenschaften: Art, Beschriftung, Multiplizitäten, Richtung                                                   |
| Layout beeinflussen             | Kontextmenü › Oberhalb/Unterhalb/Links/Rechts: setzt Richtungshinweise (`-up->`), keine Koordinaten            |
| Typ ändern                      | Eigenschaften › Typ (nur das Schlüsselwort wird ersetzt)                                                      |
| Mitglieder ausblenden           | Eigenschaften › „Mitglieder ausblenden“ (`hide Klasse members`)                                               |

![Klassendiagramm](images/04-klassendiagramm.png)

**Wichtig:** Der Editor speichert keine Koordinaten. PlantUML berechnet das Layout; Ziehen verändert Struktur oder
Layout-Hinweise im Text.

## 5. Mit dem Text arbeiten

* Syntaxhervorhebung, Fehlerunterstreichung, Vervollständigung (Schlüsselwörter, deklarierte Bezeichner, Farben, `skinparam`).
* **F2** benennt das Symbol unter dem Cursor samt allen Verwendungen um.
* **Strg/Cmd+Klick** auf einen Bezeichner springt zur Deklaration.
* Mehrfachcursor (Alt+Klick, Alt+Ziehen für Rechtecke), Suchen/Ersetzen, **Strg+/** schaltet Kommentare um.
* Markieren mit der Maus: Doppelklick wählt ein Wort, Dreifachklick eine Zeile. Ein Klick auf die **Zeilennummer**
  markiert die ganze Zeile; zieht man dort weiter, werden mehrere Zeilen markiert, Umschalt+Klick erweitert die Auswahl.
  Beim Ziehen über den Rand scrollt der Editor mit, und man kann bis hinter die letzte Zeile scrollen. Markierter Text
  lässt sich mit der Maus verschieben.
* Falten von Fragmenten, Paketen, Klassenrümpfen und Notizen.
* Rückgängig (Strg+Z) und Wiederholen (Strg+Y) gelten für Text **und** Grafik gemeinsam, mindestens 200 Schritte.

Unbekannte oder nicht unterstützte Konstrukte (z. B. `!procedure`, Makros, `<style>`) werden **nie verändert**. In der
Grafik erscheinen sie ohne Ziehgriffe; ein Klick zeigt „Nur im Text bearbeitbar“.

## 6. Fehler

![Fehlerzustand: veraltete Grafik, Banner mit Zeilennummer](images/06-fehlerzustand.png)

Bei einem Syntaxfehler bleibt die letzte gültige Grafik **ausgegraut** sichtbar, ein Banner nennt Zeile und Meldung
(Klick springt zur Zeile), der Fehler ist im Text unterstrichen, und die grafische Bearbeitung ist gesperrt, bis der
Fehler behoben ist. Danach ist alles wieder bearbeitbar.

## 7. Export, Import, Teilen

![Exportdialog](images/07-export-dialog.png)

* **Export:** SVG (mit eingebettetem Quelltext, abschaltbar), PNG (1×–3×, transparent oder weiß), `.puml`, Kopieren
  als SVG/PNG/Markdown-Block.
* **Import:** Text oder kodierte PlantUML-URL aus der Zwischenablage, von PlantUML erzeugte SVG-/PNG-Dateien (eingebetteter
  Quelltext), Markdown-Dateien mit ```` ```plantuml ````-Block (der erste Block wird geöffnet).
* **Teilen per Link:** Der Quelltext wird komprimiert im URL-Fragment (`#…`) abgelegt; es verlässt den Browser nicht,
  solange Sie den Link nicht weitergeben.
* **Entwürfe:** Änderungen werden 5 Sekunden nach der letzten Eingabe lokal gesichert. Nach einem Absturz bietet der Editor
  die Wiederherstellung an. Beim Schließen mit ungespeicherten Änderungen erscheint eine Warnung.
* **Externe Änderungen:** Wird die geöffnete Datei außerhalb geändert, fragt der Editor beim Zurückkehren, ob neu geladen
  oder die eigene Fassung behalten werden soll.

## 8. Includes und Sicherheit

* `!include` auf **lokale Dateien** kann der Browser nicht auflösen. Die Zeile bleibt im Text unverändert, wird für
  die Vorschau aber übersprungen; ein Hinweis weist darauf hin. Davon abhängige Elemente erscheinen nicht in der Grafik.
* Entfernte Includes (`!includeurl`, `!include https://…`) sind **standardmäßig gesperrt**. Freigabe: Diagramm › Einstellungen
  › „Entfernte Includes erlauben“.
* Ein **Render-Server** wird nur verwendet, wenn Sie ihn unter Diagramm › Render-Server … eintragen. Dann werden Diagramminhalte an
  diesen Server gesendet; die Statusleiste und ein Banner zeigen das an. Der Server muss CORS für die Editor-Origin erlauben.
* Links im Diagramm öffnen erst nach Bestätigung.

## 9. Tastatur

Drücken Sie **?** oder **Strg+/** für die Übersicht. Die wichtigsten Kürzel:

| Kürzel                      | Wirkung                                                              |
| --------------------------- | -------------------------------------------------------------------- |
| Strg+Z / Strg+Y             | Rückgängig / Wiederholen                                             |
| Strg+S (Umschalt: Speichern unter) | Speichern                                                     |
| Strg+C / X / V / D          | Kopieren / Ausschneiden / Einfügen / Duplizieren der Auswahl         |
| Entf                        | Auswahl löschen (Rückfrage bei mehr als 3 betroffenen Zeilen)        |
| F2                          | Umbenennen                                                           |
| Esc                         | Geste, Eingabe oder Menü abbrechen; beendet auch den Vollbildmodus   |
| Tab / Umschalt+Tab          | (Zeichenfläche) nächstes/vorheriges Element auswählen                |
| Alt+↑ / Alt+↓               | (Zeichenfläche) ausgewählte Nachricht eine Position verschieben      |
| Strg+Mausrad, Leertaste+Ziehen | Zoomen bzw. Ansicht verschieben (auch mittlere Maustaste)         |

Die Palette ist per Tastatur bedienbar: Element fokussieren, **Enter** fügt es nach der aktuellen Auswahl ein.

![Dunkles Farbschema](images/05-dunkel.png)

## 10. Bekannte Einschränkungen

Siehe `docs/decisions/ADR-0009-deviations-and-scope.md`: keine Tabs, kein Ordnerzugriff für lokale Includes, kein
PDF-Export, keine Minikarte, Zoom per Touch-Pinch nur über Trackpad-Gesten, bei sehr großen Diagrammen kann das Rendern
kurz die Eingabe verzögern.
