# ADR-0004: Zuordnung SVG ↔ Modell (Ergebnis des Spikes SY-40)

- Status: angenommen
- Bezug: SY-40, SY-41, SY-42, SY-43, CV-04, CV-05

## Spike: Welche Metadaten enthält das SVG?

Untersucht mit `scripts/spike-svg.mjs` und `scripts/engine-probe.mjs` gegen `@plantuml/core@1.2026.10`:

| Element                    | Metadaten im SVG                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Sequenz: Teilnehmer        | Klassen `participant-head`, `participant-tail`, `participant-lifeline`; `data-qualified-name`, `data-entity-uid` |
| Sequenz: Nachrichten       | Klasse `message`, `data-source-line` (0-basiert relativ zu `@startuml`), `data-entity-1/2`         |
| Klasse: Klassifizierer     | Klasse `entity`, `data-qualified-name`, `data-source-line`                                         |
| Klasse: Container          | Klasse `cluster`, `data-qualified-name`, `data-source-line`                                        |
| Klasse: Beziehungen        | Klasse `link`, `data-source-line`, `data-entity-1/2`                                               |
| Sequenz: Fragmente, Notizen | **keine** Metadaten                                                                               |

Außerdem verifiziert: Die Engine löst einen Kurznamen nur dann zur qualifizierten Klasse auf, wenn die Deklaration
**vor** der Beziehung steht; der Editor bildet das im Modell nach (`fromClass`/`toClass`) und qualifiziert beim
Verschieben in Container frühere Beziehungen (CL-02, SY-17).

## Entscheidung

- **Primär** (SY-41): Zuordnung über `data-source-line` und `data-qualified-name` (Paket `@puml/mapping`).
  Der Zeilenversatz zwischen SVG und Dokument wird aus der Diagrammstartzeile berechnet.
- **Heuristik** nur dort, wo Metadaten fehlen: Fragmente (Rahmen in Reihenfolge, Schlüsselwort), Notizen (gelbe
  Formen in Textreihenfolge). Diese Zuordnungen sind im Ergebnis als `via: 'heuristic'` markiert (Entwicklermodus).
- **Keine Marker im Quelltext** (SY-43) nötig: Der Fallback „temporäre Markierungen in eine Kopie des Quelltexts
  einfügen“ wird nicht verwendet. Er bleibt als Option, falls künftige Engine-Versionen Metadaten entfernen.
- Elemente ohne sichere Zuordnung bleiben sichtbar, sind aber nicht grafisch editierbar (SY-42). Der
  **Entwicklermodus** (Ansicht › Entwicklermodus) listet nicht zugeordnete Modellelemente und SVG-Elemente ohne Modell.
- Trefferprüfung: Kanten über Abstand zum Pfad (Toleranz ≥ 8 px, CV-04), sonst kleinstes umschließendes Rechteck.

## Folgen

- Ein Engine-Update kann die Zuordnung brechen. Deshalb ist die Engine-Version gepinnt (NF-41), und der Mapping-Test
  im Browser (E2E) schlägt bei fehlenden Zuordnungen an.
