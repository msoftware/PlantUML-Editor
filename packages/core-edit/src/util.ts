import type { BuiltModel } from '@puml/core-model';
import type { CstDocument, Line, Stmt } from '@puml/core-parser';

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

export interface EditResult {
  edits: TextEdit[];
  /** Offset im ALTEN Text, an dem neu eingefügter Inhalt beginnt (für Auswahl nach dem Edit). */
  focusOffset?: number;
  /** Anzahl der betroffenen Zeilen (für den Löschhinweis SY-16). */
  affectedLines?: number;
  /** Fachlicher Fehler: Operation nicht möglich. */
  error?: string;
}

export const noop = (): EditResult => ({ edits: [] });
export const fail = (error: string): EditResult => ({ edits: [], error });

/** Wendet Edits (alle in Koordinaten des Ausgangstexts) an. */
export function applyEdits(text: string, edits: TextEdit[]): string {
  const sorted = [...edits].sort((a, b) => a.from - b.from || (a.to === a.from ? -1 : 1) - (b.to === b.from ? -1 : 1));
  let out = '';
  let pos = 0;
  for (const e of sorted) {
    if (e.from < pos) throw new Error(`Überlappende Edits bei ${e.from}`);
    out += text.slice(pos, e.from) + e.insert;
    pos = e.to;
  }
  return out + text.slice(pos);
}

/** Bildet einen Offset des alten Texts auf den neuen ab. */
export function mapOffset(edits: TextEdit[], offset: number): number {
  let shift = 0;
  for (const e of [...edits].sort((a, b) => a.from - b.from)) {
    if (e.from >= offset && !(e.from === offset && e.to === e.from)) break;
    if (e.to <= offset) shift += e.insert.length - (e.to - e.from);
    else shift += e.insert.length - (offset - e.from);
  }
  return offset + shift;
}

export interface Style {
  indentUnit: string;
  arrowSpaces: boolean;
  eol: string;
}

export function detectStyle(built: BuiltModel): Style {
  const { doc, diagram } = built;
  let tab = 0;
  let minSpaces = Infinity;
  for (let i = diagram.startLine + 1; i < (diagram.endLine < 0 ? doc.lines.length : diagram.endLine); i++) {
    const t = doc.lines[i].text;
    if (/^\S/.test(t) || t.trim() === '') continue;
    const ws = /^[ \t]*/.exec(t)![0];
    if (ws.includes('\t')) tab++;
    else if (ws.length > 0) minSpaces = Math.min(minSpaces, ws.length);
  }
  const indentUnit = tab > 0 ? '\t' : Number.isFinite(minSpaces) ? ' '.repeat(minSpaces) : '  ';
  let sp = 0;
  let nosp = 0;
  for (const s of diagram.stmts) {
    const f = s.fromSpan as { to: number } | undefined;
    const a = s.arrowSpan as { from: number } | undefined;
    if (f && a) {
      if (a.from - f.to > 0) sp++;
      else nosp++;
    }
  }
  return { indentUnit, arrowSpaces: nosp <= sp, eol: doc.eol };
}

export const indentOf = (line: Line): string => /^[ \t]*/.exec(line.text)![0];

/** Verschiebt die Einrückung eines Zeilentexts: delta>0 → Präfix ergänzen, delta<0 → abschneiden. */
export function reindent(text: string, from: string, to: string): string {
  if (text.trim() === '') return text;
  if (text.startsWith(from)) return to + text.slice(from.length);
  // abweichende Einrückung: so viel wie möglich entfernen
  const ws = /^[ \t]*/.exec(text)![0];
  return to + text.slice(Math.min(ws.length, from.length));
}

/** Erste Zeile des Blocks inklusive direkt darüberstehender Kommentare (SY-16). */
export function attachedStart(doc: CstDocument, stmts: Stmt[], firstLine: number): number {
  let start = firstLine;
  const byLast = new Map(stmts.map((s) => [s.lastLine, s]));
  for (;;) {
    const prev = byLast.get(start - 1);
    if (prev && prev.kind === 'comment') start = prev.firstLine;
    else break;
  }
  return start;
}

export interface LineRange {
  first: number;
  last: number;
}

/** Textbereich ganzer Zeilen [first..last] einschließlich Zeilenende. */
export function lineSpan(doc: CstDocument, r: LineRange): { from: number; to: number } {
  const lastLine = doc.lines[r.last];
  return { from: doc.lines[r.first].from, to: lastLine.next };
}

/** Texte der Zeilen [first..last] (ohne Zeilenende). */
export function linesText(doc: CstDocument, r: LineRange): string[] {
  const out: string[] = [];
  for (let i = r.first; i <= r.last; i++) out.push(doc.lines[i].text);
  return out;
}

/** Fügt ganze Zeilen vor der Zeile `lineNo` ein. */
export function insertLinesAt(doc: CstDocument, lineNo: number, texts: string[], eol: string): TextEdit {
  if (lineNo >= doc.lines.length) {
    // hinter der letzten Zeile
    const last = doc.lines[doc.lines.length - 1];
    const prefix = last.eol === '' && last.text !== '' ? eol : '';
    return {
      from: last.to + last.eol.length,
      to: last.to + last.eol.length,
      insert: prefix + texts.map((t) => t + eol).join(''),
    };
  }
  const at = doc.lines[lineNo].from;
  return { from: at, to: at, insert: texts.map((t) => t + eol).join('') };
}

/** Löscht ganze Zeilen [first..last]. */
export function deleteLines(doc: CstDocument, r: LineRange): TextEdit {
  const { from, to } = lineSpan(doc, r);
  const lastLine = doc.lines[r.last];
  if (lastLine.eol === '' && r.first > 0) {
    // letzte Zeile ohne Zeilenende: das Ende der Vorzeile mit entfernen
    const prev = doc.lines[r.first - 1];
    return { from: prev.to, to, insert: '' };
  }
  return { from, to, insert: '' };
}

export function formatName(name: string): string {
  return /^[^\s"<>\-:\[\],{}#]+$/.test(name) ? name : `"${name}"`;
}

/** Eindeutiger Name nach dem Muster Basis1, Basis2, … */
export function uniqueName(base: string, taken: Set<string>): string {
  for (let i = 1; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
}

/** Wandelt tatsächliche Zeilenumbrüche in PlantUML-Escapes um. */
export const escapeLabel = (s: string) => s.replace(/\r?\n/g, '\\n');

export function endLineOf(built: BuiltModel): number {
  return built.diagram.endLine < 0 ? built.doc.lines.length : built.diagram.endLine;
}
