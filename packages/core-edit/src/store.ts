import { applyEdits, type TextEdit } from './util';

export type ChangeSource = 'user' | 'graphic' | 'undo' | 'redo' | 'load' | 'external';

export interface ChangeEvent {
  text: string;
  /** Edits in Koordinaten des vorherigen Texts. */
  edits: TextEdit[];
  source: ChangeSource;
  /** Auswahl, die nach Undo/Redo wiederhergestellt werden soll (SY-61). */
  selection?: string[];
}

interface Entry {
  forward: TextEdit[];
  inverse: TextEdit[];
  label: string;
  group?: string;
  time: number;
  selectionBefore?: string[];
  selectionAfter?: string[];
}

/** Kehrt Edits um: Ergebnis in Koordinaten des neuen Texts. */
export function invertEdits(oldText: string, edits: TextEdit[]): TextEdit[] {
  const sorted = [...edits].sort((a, b) => a.from - b.from);
  let shift = 0;
  const out: TextEdit[] = [];
  for (const e of sorted) {
    out.push({ from: e.from + shift, to: e.from + shift + e.insert.length, insert: oldText.slice(e.from, e.to) });
    shift += e.insert.length - (e.to - e.from);
  }
  return out;
}

/**
 * Einziger beschreibbarer Zustand der Anwendung (Prinzip 1): Quelltext + gemeinsame
 * Undo/Redo-Historie für Text- und Grafikänderungen. DOM-frei.
 */
export class DocumentStore {
  private text: string;
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];
  private listeners = new Set<(e: ChangeEvent) => void>();
  private cleanText: string;
  readonly limit: number;
  /** Zeitfenster, in dem Tippen zu einem Undo-Schritt zusammengefasst wird. */
  groupMs = 800;
  now: () => number = () => Date.now();

  constructor(text = '', limit = 500) {
    this.text = text;
    this.cleanText = text;
    this.limit = Math.max(limit, 200);
  }

  getText(): string {
    return this.text;
  }
  get dirty(): boolean {
    return this.text !== this.cleanText;
  }
  markClean(): void {
    this.cleanText = this.text;
  }
  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get undoDepth(): number {
    return this.undoStack.length;
  }

  subscribe(fn: (e: ChangeEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(e: ChangeEvent) {
    for (const l of this.listeners) l(e);
  }

  /** Ersetzt den gesamten Inhalt (Datei öffnen); setzt die Historie zurück. */
  load(text: string): void {
    const edits: TextEdit[] = [{ from: 0, to: this.text.length, insert: text }];
    this.text = text;
    this.cleanText = text;
    this.undoStack = [];
    this.redoStack = [];
    this.emit({ text, edits, source: 'load' });
  }

  /** Wendet eine Transaktion an (ein Undo-Schritt). `groupKey` fasst Tippen zusammen. */
  transact(
    edits: TextEdit[],
    opts: {
      source?: 'user' | 'graphic' | 'external';
      label?: string;
      groupKey?: string;
      selectionBefore?: string[];
      selectionAfter?: string[];
    } = {},
  ): boolean {
    if (edits.length === 0) return false;
    const source = opts.source ?? 'graphic';
    const old = this.text;
    const next = applyEdits(old, edits);
    if (next === old) return false;
    const inverse = invertEdits(old, edits);
    const t = this.now();
    const last = this.undoStack[this.undoStack.length - 1];
    if (
      source === 'user' &&
      opts.groupKey &&
      last &&
      last.group === opts.groupKey &&
      t - last.time <= this.groupMs &&
      this.redoStack.length === 0
    ) {
      // Tippen zusammenfassen: neuen Gesamt-Edit relativ zum Ausgangstext des Eintrags bilden
      const base = applyEdits(old, last.inverse);
      const fwd = diffEdit(base, next);
      last.forward = fwd ? [fwd] : [];
      last.inverse = fwd ? invertEdits(base, [fwd]) : [];
      last.time = t;
    } else {
      this.undoStack.push({
        forward: edits,
        inverse,
        label: opts.label ?? (source === 'user' ? 'Texteingabe' : 'Änderung'),
        group: opts.groupKey,
        time: t,
        selectionBefore: opts.selectionBefore,
        selectionAfter: opts.selectionAfter,
      });
      if (this.undoStack.length > this.limit) this.undoStack.shift();
    }
    this.redoStack = [];
    this.text = next;
    this.emit({ text: next, edits, source });
    return true;
  }

  undo(): boolean {
    const e = this.undoStack.pop();
    if (!e) return false;
    this.text = applyEdits(this.text, e.inverse);
    this.redoStack.push(e);
    this.emit({ text: this.text, edits: e.inverse, source: 'undo', selection: e.selectionBefore });
    return true;
  }

  redo(): boolean {
    const e = this.redoStack.pop();
    if (!e) return false;
    this.text = applyEdits(this.text, e.forward);
    this.undoStack.push(e);
    this.emit({ text: this.text, edits: e.forward, source: 'redo', selection: e.selectionAfter });
    return true;
  }
}

/** Kleinster zusammenhängender Edit, der `a` in `b` überführt. */
export function diffEdit(a: string, b: string): TextEdit | null {
  if (a === b) return null;
  let s = 0;
  const max = Math.min(a.length, b.length);
  while (s < max && a[s] === b[s]) s++;
  let ea = a.length;
  let eb = b.length;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) {
    ea--;
    eb--;
  }
  return { from: s, to: ea, insert: b.slice(s, eb) };
}
