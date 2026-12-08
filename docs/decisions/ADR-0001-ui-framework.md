# ADR-0001: UI-Framework und Werkzeugkette

- Status: angenommen
- Bezug: Abschnitt 3.3 und 12.4 des Anforderungsdokuments, NF-44, NF-60/61

## Kontext

Die Anwendung ist eine reine Web-App (Entscheidung des Auftraggebers: keine VS-Code-Erweiterung, kein Electron).
Sie brauchte ein Framework für eine zustandsreiche Oberfläche (Panels, Canvas-Overlay, Formulare), einen
Texteditor mit Syntaxhervorhebung, Autovervollständigung und Diagnosen sowie eine schnelle Entwicklungs- und
Testumgebung.

## Entscheidung

| Bereich       | Wahl                                | Begründung                                                                                         |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| UI-Framework  | **Svelte 5** (Runes)                | Kleines Bundle, feingranulare Reaktivität ohne virtuelles DOM; passt zu vielen kleinen Overlay-Updates. |
| Build         | **Vite 8**                          | Schneller Dev-Server, statischer Build (NF-43), Service-Worker-Plugin (`vite-plugin-pwa`).         |
| Texteditor    | **CodeMirror 6**                    | Modular, eigene Sprache (StreamLanguage), Lint, Autocomplete, Faltung, Mehrfachcursor, MIT-Lizenz. |
| Sprache       | **TypeScript** (strict)             | Statische Sicherheit für Modell und Befehle.                                                       |
| Tests         | **Vitest**, **fast-check**, **Playwright** | Unit-/Korpus-/Property-Tests im selben Werkzeug wie Vite; E2E im echten Browser.           |
| Paketverwaltung | **pnpm** Workspace                | Monorepo mit klaren Paketgrenzen (`packages/*`, `apps/web`).                                       |

Die Kernpakete `core-parser`, `core-model`, `core-edit` sind **frei von DOM und Framework** (NF-44). Sie laufen in
Node (Vitest) und im Browser identisch. Svelte kommt ausschließlich in `apps/web` zum Einsatz; `packages/ui`
enthält nur reine TypeScript-Module (Palette, Eigenschaftsschemata, Drop-Regeln), die ebenfalls ohne Framework
testbar sind.

## Folgen

- Der gemeinsame Zustand liegt in einer Klasse (`AppState`, Svelte-Runes); der **DocumentStore** ist die einzige
  schreibbare Quelle des Textes (Leitprinzip „Text ist die Wahrheit“).
- CodeMirror führt **keine eigene Historie**; Rückgängig/Wiederholen laufen über den gemeinsamen Store (SY-60).
- Prettier mit `prettier-plugin-svelte`, ESLint nur für TypeScript; Svelte-Dateien prüft `svelte-check`.
