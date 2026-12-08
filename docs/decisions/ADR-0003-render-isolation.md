# ADR-0003: Render-Isolation (versteckter iframe statt Web Worker)

- Status: angenommen, mit **dokumentierter Abweichung** von NF-05
- Bezug: Abschnitt 3.1 (Render Service), NF-05, NF-07, NF-12, NF-21, SY-22

## Kontext

Die Anforderung nennt „Web Worker oder isoliertes iframe“. Verwendet wird die offizielle Engine `@plantuml/core`
(TeaVM-Build von PlantUML, MIT-Lizenz, Version in der Oberfläche sichtbar, NF-41).

## Spike-Ergebnis

1. **Web Worker**: Die Engine scheitert dort sofort (`window is not defined`). Mit einem `window`/`document`-Stub folgt
   `XMLSerializer is not defined`: Die Engine erzeugt das SVG als echtes DOM und serialisiert es. Ein Worker bräuchte
   eine vollständige DOM-Implementierung samt Schriftmessung. Das Risiko (abweichende Layouts, NF-42) überwiegt.
2. **iframe**: Die Engine läuft in einem versteckten **same-origin** iframe (`public/engine/frame.html` + `frame.js`),
   Kommunikation über `postMessage` mit Prüfung von `source` und `origin`.

## Entscheidung

Rendern im versteckten iframe, gesteuert von `IframeRenderer`/`RenderService`:

- Lazy-Start beim ersten Rendern (NF-07), danach per Service Worker vorab zwischengespeichert (ADR-0009).
- Nur das Ergebnis des **neuesten** Auftrags wird verwendet (SY-22); Aufträge haben ein **Timeout von 10 s**, danach
  wird das iframe verworfen und neu gestartet (NF-21).
- Das iframe hat eine **eigene, strengere CSP**; nur dort ist `'unsafe-eval'` erlaubt, weil die Engine es braucht
  (Abweichung von NF-12, auf das iframe begrenzt). Die Hauptseite hat **kein** `unsafe-eval`.
- Ein optionaler externer Render-Server (`RemoteRenderer`) ist frei konfigurierbar (Entscheidung des Auftraggebers),
  standardmäßig aus; die Oberfläche zeigt dauerhaft an, wenn Inhalte dorthin gesendet werden (NF-14).

## Messung und Abweichung

Same-origin-iframes teilen sich den Hauptthread. Gemessen (Chromium, 20 Teilnehmer / 100 Nachrichten): Rendern
rund 380 ms insgesamt, längster Frame-Abstand **182 ms**. Für typische Diagramme (< 50 Elemente) liegt er darunter.
Die Vorgabe „Eingabeverzögerung < 150 ms“ (NF-05) wird bei sehr großen Diagrammen **knapp verfehlt**.

Abmilderung: Entprellung (Standard 150 ms, einstellbar), Vorrang des Textcursors, alte Grafik bleibt stehen.
Offener Verbesserungspfad (siehe `docs/open-questions.md`): ein **cross-origin** iframe auf einer eigenen Domain
(eigener Prozess) oder eine DOM-Implementierung im Worker.
