# ADR-0002: Parser-Ansatz (verlustfreier, zeilenbasierter CST)

- Status: angenommen
- Bezug: SY-01…SY-04, SY-10, SY-19, NF-01/02, NF-44

## Kontext

Jede grafische Aktion muss als **minimaler Text-Patch** wirken; Kommentare, Formatierung und unbekannte Konstrukte
müssen byte-genau erhalten bleiben. Ein klassischer AST, aus dem der Text neu erzeugt wird, scheidet damit aus.
PlantUML hat keine veröffentlichte formale Grammatik; die Syntax ist zeilenorientiert und enthält viele
Sonderformen.

## Entscheidung

Ein **handgeschriebener, zeilenbasierter, verlustfreier Concrete Syntax Tree** mit absoluten Zeichenspannen:

- Jede Zeile wird in Tokens zerlegt, deren Konkatenation exakt die Zeile ergibt (inkl. Leerraum, Kommentare,
  Zeilenende; `printDocument(parseDocument(t)) === t` ist eine geprüfte Invariante, SY-01).
- Anweisungen sind Knoten mit Zeilenbereich und Teil-Spannen (z. B. Pfeil, Beschriftung). Mehrzeilige Konstrukte
  (Notizen, Klassenrümpfe, Fragmente, Blockkommentare) werden als Einheit erkannt (SY-04).
- Der Parser ist **fehlertolerant**: Unverständliches wird `unknown`/`error`-Knoten; der Rest bleibt auswertbar (SY-02).
- Nicht unterstützte Konstrukte (`!procedure`, `!include`, Makros, `<style>`, …) sind **opake Blöcke**, werden
  nie verändert (SY-03) und nur als „Nur im Text bearbeitbar“ angezeigt (CV-11).
- Auf dem CST baut ein **semantisches Modell** mit stabilen IDs auf (`p:<Name>`, `m:<n>`, `f:<n>`, `k:<qualifiziert>`,
  `r:<n>`, `c:<n>` …), das Reihenfolge, Verschachtelung und Namensauflösung wie die Engine abbildet.
- Die Diagrammtyp-Erkennung ist heuristisch (`detectType`); nicht unterstützte Typen sind „nur Vorschau“.

Verworfen: ANTLR/PEG-Grammatik (hoher Pflegeaufwand, schwer fehlertolerant, Regeln zu PlantUML-Spezialfällen würden
den Vorteil aufwiegen) und Erzeugen des Textes aus dem Modell (verletzt SY-10).

## Folgen

- Gemessen im Test (`test/unit/corpus.test.ts`): ca. 500 Zeilen unter 25 ms, 2 000 Zeilen unter 150 ms (NF-01/02).
- Der Selbstschutz (SY-19) parst nach jeder Operation erneut und nimmt sie bei neuen Fehlern oder verändertem
  opakem Inhalt zurück. Der Property-Test (10 000 zufällige Befehlsfolgen) prüft das laufend.
- Die Heuristik zur Typerkennung hat Randfälle (z. B. `entity X` allein ist mehrdeutig und gilt als Sequenz,
  `entity X { … }` als Klasse). Regressionen werden als Test aufgenommen.
