import fs from 'node:fs';
let p = 'apps/web/src/lib/interactions.svelte.ts';
let s = fs.readFileSync(p, 'utf8');
const rep = (a, b) => {
  if (!s.includes(a)) throw new Error('nicht gefunden: ' + a.slice(0, 70));
  s = s.replace(a, b);
};
rep(
  `      // neu angelegtes Element auswählen und im Text anzeigen
      const line = this.app.text.slice(0, r.focusOffset).split('\n').length;
      this.app.reveal(line);`,
  `      // neu angelegtes Element auswählen. Der Fokus bleibt auf der Zeichenfläche (kein Fokusraub durch den
      // Texteditor); die Textzeile wird über die Auswahl-Synchronisation (SY-30) passend markiert.
      const line = this.app.text.slice(0, r.focusOffset).split('\n').length - 1;
      const m = this.app.built.model;
      const el = m.type === 'other' ? undefined : m.flat.find((e) => e.firstLine === line && e.id !== 'c:root');
      if (el) {
        this.app.selection = [el.id];
        // SQ-03: die Beschriftung einer neuen Nachricht wird sofort inline bearbeitet
        if (el.kind === 'message') this.app.pendingEdit = el.id;
      }`,
);
fs.writeFileSync(p, s);
p = 'apps/web/src/lib/state.svelte.ts';
s = fs.readFileSync(p, 'utf8');
rep(
  '  revealLine = $state<{ line: number; n: number } | null>(null);\n',
  '  revealLine = $state<{ line: number; n: number } | null>(null);\n  /** Element, dessen Inline-Bearbeitung öffnet, sobald die Grafik aktuell ist (SQ-03). */\n  pendingEdit = $state<string | null>(null);\n',
);
fs.writeFileSync(p, s);
p = 'apps/web/src/components/Canvas.svelte';
s = fs.readFileSync(p, 'utf8');
rep(
  '  // SY-31: Das Element',
  `  // Inline-Bearbeitung nach dem Anlegen eines Elements öffnen, sobald Grafik und Zuordnung aktuell sind
  $effect(() => {
    const id = app.pendingEdit;
    if (!id || !app.mapping || app.stale || !app.mapping.items.has(id)) return;
    app.pendingEdit = null;
    startInlineEdit(app, id);
  });

  // SY-31: Das Element`,
);
fs.writeFileSync(p, s);
