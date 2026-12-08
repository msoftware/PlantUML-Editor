# Entwicklerhandbuch

## Architektur

Leitprinzip: **Der Text ist die einzige Wahrheit.** Jede grafische Aktion wird zu einem Befehl, der eine Liste von
Text-Edits berechnet; der Text wird nie neu erzeugt.

```
Text ──parse──▶ CST (verlustfrei) ──build──▶ Modell (stabile IDs)
  ▲                                              │
  │ Text-Edits                                   ▼
Befehl ◀── Interaktion ◀── Mapping (SVG ↔ Modell) ◀── SVG ◀── Render-Service (PlantUML-Engine)
```

| Paket / Ordner           | Inhalt                                                                                              | Abhängigkeiten      |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ------------------- |
| `packages/core-parser`   | zeilenbasierter, verlustfreier CST, Typerkennung (`detectType`), opake Blöcke                       | keine (kein DOM)    |
| `packages/core-model`    | semantisches Modell (`buildModel`), stabile IDs, Namensauflösung, Parserfehler                      | core-parser         |
| `packages/core-edit`     | Befehle → Text-Edits (`computeEdits`, `executeCommand` mit Selbstschutz), `DocumentStore` (Undo/Redo) | core-model          |
| `packages/renderer`      | `RenderService`, `IframeRenderer` (lokale Engine), `RemoteRenderer` (optional)                      | DOM                 |
| `packages/mapping`       | SVG → Elementrechtecke, Lebenslinien, Pfade (`buildMapping`)                                        | core-model, DOM     |
| `packages/ui`            | Palette, Eigenschaftsformulare, Kontextmenüs, Drop-Regeln je Diagrammtyp – **ohne Svelte**          | core-edit, mapping  |
| `packages/lang-plantuml` | CodeMirror-Sprachmodus, Vervollständigung, Diagnose                                                 | CodeMirror          |
| `apps/web`               | Svelte-Oberfläche, Zustand (`AppState`), Interaktionen, Dateien, i18n, PWA                          | alle                |
| `test/corpus`            | synthetischer Korpus (`scripts/gen-corpus.mjs`), `test/unit`, `test/e2e`                            | –                   |

Die ersten drei Pakete dürfen weder DOM noch Framework verwenden (NF-44); sie laufen in Node und im Browser gleich.

## Befehle und Edit-Regeln

* Befehle sind getrennt nach Domäne (`sequence`, `class`, `diagram`) und typisiert (`SeqCommand`, `ClassCommand`,
  `DiagramCommand`).
* `executeCommand(text, diagramIndex, command)` wendet die Edits an, parst neu und **verwirft** das Ergebnis, wenn neue
  Fehler, neue unbekannte Anweisungen oder veränderte opake Blöcke entstehen (SY-19). Edits ohne Wirkung werden entfernt.
* `focusOffset` im Ergebnis zeigt auf den neuen Inhalt (Zeilenanfang oder dahinter); die UI wählt daraus das neue Element.

### Einfügeorte (SY-12)

Deterministisch; die Fälle unter `packages/core-edit/test/cases` dokumentieren sie ausführbar.

| Element                     | Einfügeort                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| Teilnehmer / Akteur         | hinter der letzten Teilnehmerdeklaration; Drop-Position bestimmt den Index unter den Deklarationen   |
| Nachricht                   | an der angegebenen Position (Container + Index); Einrückung des Containers                          |
| Klassifizierer              | hinter der letzten Deklaration im Ziel-Container (Paket oder Wurzel), also vor den Beziehungen       |
| Beziehung                   | hinter der letzten Beziehung des Containers (vor nachfolgenden Notizen), sonst am Ende des Containers |
| Mitglied                    | letzte Zeile im Klassenrumpf; fehlt der Rumpf, wird `{ … }` angelegt                                 |
| Notiz                       | direkt hinter dem Bezugselement                                                                     |
| Diagrammeigenschaften       | `title`/`header`/`footer`/`!theme`/`skinparam` am Anfang des Diagramms, vorhandene Zeile ersetzen    |
| `hide X members`            | wie Beziehungen (Ende des Wurzel-Containers)                                                        |

Neue Zeilen übernehmen Einrückung (Leerzeichen/Tabs), Zeilenende (LF/CRLF) und Pfeilschreibweise des Dokuments (SY-11).
Anhängende Kommentare direkt über einer Zeile wandern beim Verschieben mit.

## Stabile IDs

`p:<Name>` (Teilnehmer), `m:<n>` (Nachricht, 1-basiert in Dokumentreihenfolge), `f:<n>` (Fragment), `n:<n>` (Notiz),
`k:<qualifizierter Name>` (Klassifizierer), `r:<n>` (Beziehung), `c:<n>` (Container), `c:root`.
Nummern entstehen aus der Reihenfolge; die Auswahl wird nach Textänderungen entfernt, wenn die ID verschwindet.

## Neuen Diagrammtyp hinzufügen

Beispiel: Use-Case-Diagramm (`usecase`). Die Schritte folgen der Reihenfolge Kern → UI (Meilenstein „M6 ff.“).

1. **Anforderungen ergänzen** (wie 7.1/7.2 des Anforderungsdokuments) und **Korpus erweitern**: Generator
   `scripts/gen-corpus.mjs` um Dateien unter `test/corpus/usecase/` ergänzen; `test/unit/corpus.test.ts` prüft Round-Trip.
2. **Parser** (`packages/core-parser/src/index.ts`): `DiagramType` um `'usecase'` erweitern, `detectType` anpassen
   (Schlüsselwörter zählen; Tests für Randfälle ergänzen), Anweisungsarten (`Stmt.kind`) für die neuen Zeilen
   erkennen. Unbekanntes bleibt `unknown`/opak. Pflicht: `printDocument(parseDocument(t)) === t` (SY-01).
3. **Modell** (`packages/core-model/src/usecase.ts`): `buildUsecase(diagram, errors)` mit Elementen, Containern,
   stabilen IDs und `firstLine/lastLine`; in `buildModel` (`index.ts`) verdrahten; `Element`-Union in `types.ts` erweitern.
4. **Edit-Engine** (`packages/core-edit/src/usecase.ts`): `UsecaseCommand`-Union und `applyUsecaseCommand`;
   in `computeEdits` und in der Menge der Befehlsdomänen (`Command`) ergänzen. Einfügeorte hier dokumentieren
   und mit Fällen in `scripts/gen-edit-cases.mjs` absichern (`node scripts/gen-edit-cases.mjs`, Ergebnis prüfen und committen).
   Den Property-Test (`test/unit/property.test.ts`) um Befehlsgeneratoren erweitern.
5. **Mapping** (`packages/mapping/src/index.ts`): `mapUsecase(svg, built, model, map)`. Zuerst mit `scripts/spike-svg.mjs`
   prüfen, welche Metadaten (`data-source-line`, `data-qualified-name`, Klassen) die Engine liefert, und das Ergebnis als
   ADR festhalten. Nur wo Metadaten fehlen, Heuristiken verwenden und als `via: 'heuristic'` markieren.
6. **UI-Modul** (`packages/ui/src/modules.ts`): `DiagramTypeModule` implementieren – `palette`, `propertyFields`,
   `diagramFields`, `menu` – und in `MODULES` eintragen. Drop-Regeln (`packages/ui/src/drop.ts`) bei Bedarf ergänzen.
7. **Interaktionen** (`apps/web/src/lib/interactions.svelte.ts`): Zielberechnung in `compute` für den Typ ergänzen
   (Palette-Drop, Verbinden, Verschieben). Jede Geste braucht eine Tastaturalternative (`insertFromPalette`).
8. **Texteditor** (`packages/lang-plantuml/src/index.ts`): Schlüsselwörter des Typs für die Vervollständigung.
9. **i18n** (`apps/web/src/lib/i18n.ts`): Schlüssel in **DE und EN** ergänzen; Vorlagen in `files.ts` (`TEMPLATES`).
10. **Tests und Nachverfolgbarkeit:** Anforderungs-ID in Testnamen, E2E für Palette-Drop/Verbinden/Verschieben,
    `docs/traceability.md` und eine Zeile in `docs/decisions/ADR-0009-deviations-and-scope.md` aktualisieren.

`editable` in `AppState` (`apps/web/src/lib/state.svelte.ts`) listet die grafisch bearbeitbaren Typen – dort ergänzen.

## Qualitätsregeln

```
pnpm install
pnpm dev                 # Entwicklungsserver (kopiert zuvor die Engine nach apps/web/public/engine)
pnpm typecheck           # tsc (ohne Ausgabe) und svelte-check
pnpm lint                # ESLint + Prettier
pnpm test                # Vitest (inkl. Property-Test, 10 000 Läufe; PBT_RUNS/PBT_SEED einstellbar)
pnpm test:cov            # mit Abdeckung (Kernpakete ≥ 90 % Zeilen / 85 % Zweige)
pnpm licenses            # Lizenzprüfung aller Abhängigkeiten
pnpm build               # statische Auslieferung nach apps/web/dist
npx playwright test      # E2E (baut und startet vite preview auf Port 4173)
```

* **Commits und Tests nennen die Anforderungs-ID** (z. B. `SQ-04`, `CL-02`, `NF-13`). Siehe `docs/traceability.md`.
* Skripte, die Text mit Backslashes erzeugen (Regexe, `\n`), nie über Shell-Heredocs schreiben – dabei werden Backslashes
  verschluckt. Dateien direkt schreiben oder bearbeiten.
* **E2E und Server:** Playwright startet `vite preview` und nutzt einen bereits laufenden Server auf 4173 weiter
  (`reuseExistingServer`). Ein veralteter Server liefert einen alten Build – vor dem Testen beenden.
* Screenshots für das Handbuch: `node scripts/gen-screenshots.mjs` (gegen einen laufenden Preview-Server).

## Render-Engine

`@plantuml/core` wird von `scripts/copy-engine.mjs` nach `apps/web/public/engine/` kopiert und in einem versteckten
same-origin-iframe ausgeführt (`frame.html`, `frame.js`; Gründe und Messwerte: ADR-0003). Die Version ist in
`package.json` gepinnt (NF-41). Vor einem Update: `scripts/spike-svg.mjs` und `scripts/engine-probe.mjs` laufen lassen,
die E2E-Suite ausführen und prüfen, ob die Mapping-Metadaten (ADR-0004) unverändert sind.

## Render-Server (optional)

`RemoteRenderer` ruft `GET <URL>/svg/<kodierter Quelltext>` ab (PlantUML-Kodierung: Deflate + eigenes Base64); bei
langen Quelltexten (URL ≥ 4000 Zeichen) sendet er stattdessen `POST <URL>/svg`. Der Server muss `Access-Control-Allow-Origin` für die Editor-Origin liefern. Der Zeilenversatz im SVG (`data-source-line`) hängt von
der Serverversion ab; ohne diese Attribute bleibt die Grafik sichtbar, ist aber nicht grafisch editierbar (SY-42).
