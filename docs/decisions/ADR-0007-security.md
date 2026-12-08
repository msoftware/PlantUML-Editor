# ADR-0007: Sicherheit, Datenschutz und Content Security Policy

- Status: angenommen
- Bezug: NF-10…NF-14, NF-12

## Entscheidung

- **Lokal und privat.** Kein Diagramminhalt verlässt den Browser. Es gibt keine Telemetrie, keine CDN-Ressourcen,
  keine Schriftarten von Dritten. Der E2E-Test „Datenschutz“ protokolliert alle Netzwerkanfragen und erwartet, dass
  nur die eigene Origin angesprochen wird (NF-10).
- **SVG-Bereinigung (NF-11).** Jedes gerenderte SVG läuft vor dem Einfügen ins DOM durch DOMPurify (Skripte,
  Event-Attribute, `foreignObject` entfernt). Links dürfen nur `http`, `https`, `mailto` oder `#` verwenden und
  erhalten `rel="noopener noreferrer"`; ein Klick öffnet erst nach **Bestätigung** (Dialog „Link öffnen?“).
- **CSP der Hauptseite:** `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
  Kein `unsafe-eval`, kein `unsafe-inline` für Skripte. `style-src 'unsafe-inline'` ist für CodeMirror und die
  berechneten Positionsstile nötig. `connect-src` erlaubt `http:`/`https:`, damit ein vom Betreiber konfigurierter
  Render-Server erreichbar ist; ohne Konfiguration erfolgt keine solche Anfrage.
- **CSP des Engine-iframes:** `default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'`.
  `unsafe-eval` ist dort wegen der Engine erforderlich (Abweichung von NF-12, begründet und auf das iframe begrenzt, siehe ADR-0003).
- **Entfernte Includes (NF-13).** `!includeurl` und `!include https://…` (auch `_many`, `_once`, `!includesub`) werden vor dem
  Rendern durch einen Kommentar ersetzt, ein Banner meldet die Sperre. Freigabe nur bewusst über
  Einstellungen › „Entfernte Includes erlauben“.
- **Render-Server (NF-14).** Standardmäßig aus; die URL ist frei einstellbar. Aktiv zeigt die Statusleiste
  „Render-Server: URL“ und ein Banner weist darauf hin, dass Inhalte gesendet werden. Hinweis zu CORS im Dialog.
- **Fehlerprotokoll (NF-22).** Unerwartete Fehler werden abgefangen, mit Kontext lokal (localStorage, letzte 50)
  protokolliert und als verständliche Meldung angezeigt.
