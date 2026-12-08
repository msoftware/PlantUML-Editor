import { buildModel, type BuiltModel } from '@puml/core-model';
import { parseDocument } from '@puml/core-parser';
import { applyClassCommand, type ClassCommand } from './class';
import { applyDiagramCommand, type DiagramCommand } from './diagram';
import { applySequenceCommand, type SeqCommand } from './sequence';
import { applyEdits, mapOffset, type EditResult, type TextEdit } from './util';

export * from './util';
export * from './diagram';
export * from './copy';
export * from './store';
export type { SeqCommand, ContainerRef, InsertPos } from './sequence';
export type { ClassCommand, RelationParts } from './class';
export { applySequenceCommand } from './sequence';
export { applyClassCommand } from './class';

export type Command =
  | { domain: 'sequence'; cmd: SeqCommand }
  | { domain: 'class'; cmd: ClassCommand }
  | { domain: 'diagram'; cmd: DiagramCommand };

/** Reine Funktion: (Modell, Befehl) → Text-Edits. */
export function computeEdits(built: BuiltModel, command: Command): EditResult {
  switch (command.domain) {
    case 'sequence':
      if (built.model.type !== 'sequence') return { edits: [], error: 'Kein Sequenzdiagramm' };
      return applySequenceCommand(built, command.cmd);
    case 'class':
      if (built.model.type !== 'class') return { edits: [], error: 'Kein Klassendiagramm' };
      return applyClassCommand(built, command.cmd);
    case 'diagram':
      return applyDiagramCommand(built, command.cmd);
  }
}

export interface ExecResult {
  ok: boolean;
  text: string;
  edits: TextEdit[];
  /** Offset im NEUEN Text, an dem eingefügter Inhalt beginnt. */
  focusOffset?: number;
  affectedLines?: number;
  error?: string;
  /** true, wenn der Selbstschutz (SY-19) die Operation zurückgenommen hat. */
  rolledBack?: boolean;
}

function countProblems(b: BuiltModel) {
  let unknown = 0;
  const opaque: string[] = [];
  for (const s of b.diagram?.stmts ?? []) {
    if (s.kind === 'unknown') unknown++;
    if (s.kind === 'opaque')
      opaque.push(
        b.doc.lines
          .slice(s.firstLine, s.lastLine + 1)
          .map((l) => l.text.trim())
          .join('\n'),
      );
  }
  return { errors: b.errors.length, unknown, opaque };
}

/**
 * Wendet einen Befehl an und prüft das Ergebnis (SY-19): Neue Parserfehler oder veränderte
 * opake Blöcke führen zur automatischen Rücknahme.
 */
export function executeCommand(text: string, diagramIndex: number, command: Command): ExecResult {
  const before = buildModel(parseDocument(text), diagramIndex);
  let r: EditResult;
  try {
    r = computeEdits(before, command);
  } catch (e) {
    return { ok: false, text, edits: [], error: `Interner Fehler: ${(e as Error).message}`, rolledBack: true };
  }
  if (r.error) return { ok: false, text, edits: [], error: r.error };
  // Edits, die den Text nicht verändern (z. B. gleiche Beschriftung), verwerfen: kein Undo-Schritt, kein Diff
  r = { ...r, edits: r.edits.filter((e) => text.slice(e.from, e.to) !== e.insert) };
  if (r.edits.length === 0) return { ok: true, text, edits: [] };
  let next: string;
  try {
    next = applyEdits(text, r.edits);
  } catch (e) {
    return { ok: false, text, edits: [], error: `Interner Fehler: ${(e as Error).message}`, rolledBack: true };
  }
  const after = buildModel(parseDocument(next), diagramIndex);
  const pb = countProblems(before);
  const pa = countProblems(after);
  const deleting = (command.domain === 'sequence' || command.domain === 'class') && command.cmd.type === 'Delete';
  const editsOpaque = command.domain === 'diagram' && command.cmd.type === 'SetTheme';
  // Vorhandene opake Blöcke müssen unverändert erhalten bleiben (SY-03); neue dürfen hinzukommen.
  const remaining = [...pa.opaque];
  let opaqueChanged = false;
  if (!deleting && !editsOpaque) {
    for (const o of pb.opaque) {
      const i = remaining.indexOf(o);
      if (i < 0) {
        opaqueChanged = true;
        break;
      }
      remaining.splice(i, 1);
    }
  }
  if (pa.errors > pb.errors || pa.unknown > pb.unknown || opaqueChanged) {
    return {
      ok: false,
      text,
      edits: [],
      rolledBack: true,
      error: `Interner Fehler: Die Operation „${command.cmd.type}“ hätte ungültigen Text erzeugt und wurde zurückgenommen.`,
    };
  }
  return {
    ok: true,
    text: next,
    edits: r.edits,
    affectedLines: r.affectedLines,
    focusOffset: r.focusOffset === undefined ? undefined : mapOffset(r.edits, r.focusOffset),
  };
}
