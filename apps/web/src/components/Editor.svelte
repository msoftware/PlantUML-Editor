<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { EditorState, Transaction, type ChangeSpec } from '@codemirror/state';
  import {
    EditorView,
    keymap,
    lineNumbers,
    highlightActiveLine,
    drawSelection,
    highlightActiveLineGutter,
    rectangularSelection,
    crosshairCursor,
    dropCursor,
    scrollPastEnd,
  } from '@codemirror/view';
  import { defaultKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
  import { foldGutter, foldKeymap, indentOnInput, bracketMatching, foldService } from '@codemirror/language';
  import { closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
  import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
  import { lintKeymap, forceLinting } from '@codemirror/lint';
  import { plantumlSupport } from '@puml/lang-plantuml';
  import type { AppState } from '../lib/state.svelte';

  let { app }: { app: AppState } = $props();

  let host: HTMLDivElement;
  let view: EditorView;
  let applying = false;

  /** Modellelement zu einem Bezeichner im Text (Teilnehmer bzw. Klasse). */
  function declFor(word: string): { id: string; line: number; name: string } | null {
    const m = app.built.model;
    if (m.type === 'sequence') {
      const p = m.participants.find((x) => x.name === word || x.display === word);
      return p ? { id: p.id, name: p.name, line: (p.decl ? p.decl.firstLine : p.firstUse) + 1 } : null;
    }
    if (m.type === 'class') {
      const c = m.classifiers.find((x) => x.name === word || x.qualified === word || x.display === word);
      return c ? { id: c.id, name: c.name, line: c.firstLine + 1 } : null;
    }
    return null;
  }
  function wordAt(pos: number): string {
    const r = view.state.wordAt(pos);
    return r ? view.state.sliceDoc(r.from, r.to) : '';
  }
  /** F2: Symbol umbenennen (TX-05): Deklaration und alle Verwendungen in einem Schritt. */
  function renameAtCursor(): boolean {
    const w = wordAt(view.state.selection.main.head);
    const d = w ? declFor(w) : null;
    if (!d) {
      app.toast(app.t('toast.noSymbol'));
      return true;
    }
    app.dialog = { name: 'rename', data: { id: d.id, old: d.name, domain: app.type } };
    return true;
  }

  /** Falten: Fragmente, Pakete, Klassenrümpfe (TX-05) – über Einrückung/Schlüsselwörter bestimmt. */
  const folding = foldService.of((state, from) => {
    const line = state.doc.lineAt(from);
    const t = line.text;
    const braceOpen = /\{\s*$/.test(t) && !/^\s*'/.test(t);
    const kw =
      /^\s*(alt|opt|loop|par|break|critical|group|box|legend|package|namespace|rectangle|folder|frame|together)\b/i.test(
        t,
      );
    const note = /^\s*[hr]?note\b(?!.*:)/i.test(t);
    if (!(braceOpen || kw || note)) return null;
    const closers = braceOpen ? /^\s*\}/ : note ? /^\s*end\s*[hr]?note\b/i : /^\s*end\b/i;
    const openers = braceOpen
      ? /\{\s*$/
      : note
        ? /^\s*[hr]?note\b(?!.*:)/i
        : /^\s*(alt|opt|loop|par|break|critical|group|box|legend|package|namespace|rectangle|folder|frame|together)\b/i;
    let depth = 0;
    for (let n = line.number + 1; n <= state.doc.lines; n++) {
      const l = state.doc.line(n).text;
      if (closers.test(l)) {
        if (depth === 0) return n > line.number + 1 ? { from: line.to, to: state.doc.line(n - 1).to } : null;
        depth--;
      } else if (openers.test(l)) depth++;
    }
    return null;
  });

  /**
   * Zeilennummern: Klick markiert die ganze Zeile, Ziehen markiert mehrere Zeilen, Umschalt+Klick erweitert.
   * Beim Ziehen über den Rand hinaus scrollt der Editor mit.
   */
  function gutterLineSelect(v: EditorView, lineBlock: { from: number }, ev: Event): boolean {
    const me = ev as MouseEvent;
    if (me.button !== 0) return false;
    const doc = v.state.doc;
    const clicked = doc.lineAt(lineBlock.from);
    const lineEnd = (n: number) => Math.min(doc.line(n).to + 1, doc.length);
    const prev = v.state.selection.main;
    let anchorLine = clicked.number;
    if (me.shiftKey) anchorLine = doc.lineAt(prev.anchor).number;
    const select = (hoverLine: number) => {
      const down = hoverLine >= anchorLine;
      const anchor = down ? doc.line(anchorLine).from : lineEnd(anchorLine);
      const head = down ? lineEnd(hoverLine) : doc.line(hoverLine).from;
      v.dispatch({ selection: { anchor, head }, scrollIntoView: true, userEvent: 'select.pointer' });
    };
    select(clicked.number);
    const move = (e: MouseEvent) => {
      const x = v.contentDOM.getBoundingClientRect().left + 2;
      const pos = v.posAtCoords({ x, y: e.clientY }, false);
      select(doc.lineAt(pos).number);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    v.focus();
    me.preventDefault();
    return true;
  }

  onMount(() => {
    const state = EditorState.create({
      doc: app.store.getText(),
      extensions: [
        lineNumbers({ domEventHandlers: { mousedown: gutterLineSelect } }),
        dropCursor(),
        scrollPastEnd(),
        highlightActiveLineGutter(),
        foldGutter(),
        folding,
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        EditorView.lineWrapping,
        EditorState.allowMultipleSelections.of(true),
        rectangularSelection(),
        crosshairCursor(),
        // TX-04: Strg/Cmd+Klick springt zur Deklaration
        EditorView.domEventHandlers({
          mousedown: (ev, v) => {
            if (!(ev.ctrlKey || ev.metaKey) || ev.button !== 0) return false;
            const pos = v.posAtCoords({ x: ev.clientX, y: ev.clientY });
            if (pos === null) return false;
            const w = wordAt(pos);
            const d = w ? declFor(w) : null;
            if (!d) return false;
            const l = v.state.doc.line(Math.min(d.line, v.state.doc.lines));
            v.dispatch({
              selection: { anchor: l.from, head: l.to },
              effects: EditorView.scrollIntoView(l.from, { y: 'center' }),
            });
            ev.preventDefault();
            return true;
          },
        }),
        // Rückgängig/Wiederholen laufen über den gemeinsamen Store (SY-60); CodeMirror führt keine eigene Historie
        keymap.of([
          { key: 'Mod-z', run: () => (app.undo(), true), preventDefault: true },
          { key: 'Mod-y', run: () => (app.redo(), true), preventDefault: true },
          { key: 'Mod-Shift-z', run: () => (app.redo(), true), preventDefault: true },
          { key: 'F2', run: () => renameAtCursor(), preventDefault: true },
          { key: 'Mod-/', run: toggleComment, preventDefault: true },
          ...closeBracketsKeymap,
          ...defaultKeymap.filter((k) => k.key !== 'Mod-z' && k.key !== 'Mod-y'),
          ...searchKeymap,
          ...foldKeymap,
          ...completionKeymap,
          ...lintKeymap,
          indentWithTab,
        ]),
        plantumlSupport({
          type: () => app.type,
          identifiers: () => {
            const m = app.built.model;
            if (m.type === 'sequence') return m.participants.map((p) => p.name);
            if (m.type === 'class') return m.classifiers.map((c) => c.name);
            return [];
          },
          diagnostics: () => app.problems.map((p) => ({ line: p.line, message: p.message })),
        }),
        EditorView.contentAttributes.of({ 'aria-label': 'PlantUML-Quelltext', spellcheck: 'false' }),
        EditorView.updateListener.of((u) => {
          const sel = u.state.selection.main;
          const l = u.state.doc.lineAt(sel.head);
          app.cursorLine = l.number;
          app.cursorCol = sel.head - l.from + 1;
          if (!u.docChanged || applying) return;
          const edits: { from: number; to: number; insert: string }[] = [];
          u.changes.iterChanges((fa, ta, _fb, _tb, ins) => edits.push({ from: fa, to: ta, insert: ins.toString() }));
          app.typed(edits);
        }),
      ],
    });
    view = new EditorView({ state, parent: host });
    return () => view.destroy();
  });

  // Änderungen aus Grafik/Undo/Redo/Laden in den Editor übernehmen.
  $effect(() => {
    const ch = app.lastChange;
    if (!ch || !view || ch.source === 'user') return;
    applying = true;
    try {
      if (ch.source === 'load') {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: ch.text },
          selection: { anchor: 0 },
          annotations: Transaction.addToHistory.of(false),
        });
      } else {
        const changes: ChangeSpec[] = ch.edits.map((e) => ({ from: e.from, to: e.to, insert: e.insert }));
        view.dispatch({ changes, annotations: Transaction.addToHistory.of(false) });
      }
    } finally {
      applying = false;
    }
  });

  // Diagnosen aktualisieren
  $effect(() => {
    void app.problems;
    if (view) forceLinting(view);
  });

  // Zeile anzeigen/markieren (Navigation aus Grafik, „Im Text anzeigen“)
  $effect(() => {
    const r = app.revealLine;
    if (!r || !view) return;
    const n = Math.min(Math.max(1, r.line), view.state.doc.lines);
    const l = view.state.doc.line(n);
    view.dispatch({
      selection: { anchor: l.from, head: l.to },
      effects: EditorView.scrollIntoView(l.from, { y: 'center' }),
    });
    view.focus();
  });

  // SY-30: Auswahl in der Grafik markiert die zugehörigen Zeilen im Text und scrollt dorthin (ohne Fokus zu stehlen)
  $effect(() => {
    const sel = app.selection;
    if (!view || !sel.length || view.hasFocus) return;
    untrack(() => {
      const m = app.built.model;
      if (m.type === 'other') return;
      const els = sel.map((id) => m.byId.get(id)).filter((e) => !!e);
      if (!els.length) return;
      const first = Math.min(...els.map((e) => (e.kind === 'participant' && e.decl ? e.decl.firstLine : e.firstLine)));
      const last = Math.max(...els.map((e) => (e.kind === 'participant' && e.decl ? e.decl.lastLine : e.lastLine)));
      const doc = view.state.doc;
      const from = doc.line(Math.min(first + 1, doc.lines)).from;
      const to = doc.line(Math.min(last + 1, doc.lines)).to;
      if (view.state.selection.main.from === from && view.state.selection.main.to === to) return;
      view.dispatch({
        selection: { anchor: from, head: to },
        effects: EditorView.scrollIntoView(from, { y: 'center' }),
      });
    });
  });

  /** Für Tests/E2E: Fokus setzen. */
  export function focus() {
    view?.focus();
  }
</script>

<div class="editor" bind:this={host} data-testid="text-editor"></div>

<style>
  .editor {
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }
  .editor :global(.cm-editor) {
    height: 100%;
    background: var(--bg-editor);
    color: var(--fg);
  }
  .editor :global(.cm-scroller) {
    font-family: var(--mono);
    font-size: 13px;
    font-variant-ligatures: none;
  }
  .editor :global(.cm-gutters) {
    background: var(--bg-panel);
    color: var(--fg-muted);
    border-right: 1px solid var(--border);
  }
  /* Aktive Zeile halbtransparent, sonst verdeckt sie die Markierung der aktuellen Zeile */
  .editor :global(.cm-activeLine),
  .editor :global(.cm-activeLineGutter) {
    background: color-mix(in srgb, var(--fg) 6%, transparent);
  }
  /* Markierung in beiden Farbschemata gut sichtbar, mit und ohne Fokus */
  .editor :global(.cm-selectionBackground) {
    background: var(--selection) !important;
  }
  .editor :global(.cm-focused .cm-selectionBackground) {
    background: var(--selection-focus) !important;
  }
  .editor :global(.cm-selectionMatch) {
    background: var(--selection-match);
  }
  .editor :global(.cm-gutterElement) {
    cursor: pointer;
  }
  .editor :global(.cm-cursor) {
    border-left-color: var(--fg);
  }
  .editor :global(.cm-tooltip) {
    background: var(--bg-panel);
    color: var(--fg);
    border: 1px solid var(--border);
  }
  .editor :global(.cm-tooltip-autocomplete ul li[aria-selected]) {
    background: var(--accent);
    color: var(--accent-fg);
  }
</style>
