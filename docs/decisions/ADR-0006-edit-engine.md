# ADR-0006: Edit-Engine, stabile IDs und gemeinsame Historie

- Status: angenommen
- Bezug: SY-10…SY-22, SY-60…SY-62, NF-20

## Entscheidung

1. **Befehle statt Mutationen.** Jede grafische Aktion ist ein typisierter Befehl
   (`{ domain: 'sequence' | 'class' | 'diagram', cmd }`). Die reine Funktion `computeEdits(modell, befehl)` liefert
   eine Liste von **Text-Edits** (`{ from, to, insert }`). Es wird nie der ganze Text neu erzeugt (SY-10).
2. **Selbstschutz (SY-19).** `executeCommand` wendet die Edits an, parst erneut und **verwirft** das Ergebnis, wenn
   neue Parserfehler, neue unbekannte Anweisungen oder veränderte opake Blöcke entstehen. Wirkungslose Edits werden
   gefiltert (kein leerer Undo-Schritt).
3. **Stabile IDs (SY-21).** IDs leiten sich aus Bezeichnern bzw. Position ab (`p:Alice`, `m:3`, `k:shop.Kunde`).
   Auswahl und Eigenschaften überleben Textänderungen, solange ein Element identifizierbar bleibt.
4. **Eine Historie.** Der `DocumentStore` hält Text, Undo-/Redo-Stapel (Umkehr-Edits) und meldet Änderungen mit
   Quelle (`user`, `graphic`, `undo`, `redo`, `load`). Eine grafische Aktion ist ein Schritt (SY-60), Tippen wird
   innerhalb von 800 ms zusammengefasst, das Limit liegt bei mindestens 200 Schritten (SY-62), die Auswahl wird
   mitgespeichert (SY-61).
5. **Stil-Erkennung (SY-11).** Einrückung (Leerzeichen/Tabs, Breite), Zeilenende und Pfeil-Schreibweise des Dokuments
   werden übernommen. CRLF, BOM und gemischte Zeilenenden bleiben erhalten (FI-04).
6. **Einfügeorte (SY-12).** Deklarationen nach der letzten Deklaration derselben Art, Nachrichten an der vom Nutzer
   bestimmten Position (Container + Index), Beziehungen vor `@enduml` bzw. am Ende des Containers,
   Notizen direkt hinter dem Bezugselement. Details in `docs/entwicklerhandbuch.md`.

## Prüfung

- 77 Snapshot-Fälle (`packages/core-edit/test/cases`) mit erwartetem Text und **Obergrenze geänderter Zeilen**.
- Property-Test (fast-check, 10 000 Läufe): zufällige Befehlsfolgen über Korpusdateien; Text bleibt parsebar, opake
  Blöcke bleiben unverändert, Undo stellt exakt den Ausgangstext her, Redo exakt den Endtext.
