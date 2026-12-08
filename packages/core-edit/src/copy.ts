import type { BuiltModel, ClassModel, SequenceModel } from '@puml/core-model';
import { attachedStart, indentOf, reindent } from './util';

/** Quelltext der Auswahl (inkl. Beziehungen zwischen ausgewählten Klassen) – für Kopieren/Duplizieren (SY-18). */
export function copyText(built: BuiltModel, ids: string[]): string[] {
  const doc = built.doc;
  const stmts = built.diagram.stmts;
  const ranges: { first: number; last: number }[] = [];
  const add = (first: number, last: number) => ranges.push({ first: attachedStart(doc, stmts, first), last });
  if (built.model.type === 'sequence') {
    const m = built.model as SequenceModel;
    for (const id of ids) {
      const e = m.byId.get(id);
      if (!e) continue;
      if (e.kind === 'participant') {
        if (e.decl) add(e.decl.firstLine, e.decl.lastLine);
      } else add(e.firstLine, e.lastLine);
    }
  } else if (built.model.type === 'class') {
    const m = built.model as ClassModel;
    const picked = new Set<unknown>();
    for (const id of ids) {
      const e = m.byId.get(id);
      if (!e) continue;
      if (e.kind === 'classifier') picked.add(e);
      add(e.firstLine, e.lastLine);
    }
    for (const r of m.relations)
      if (r.fromClass && r.toClass && picked.has(r.fromClass) && picked.has(r.toClass)) add(r.firstLine, r.lastLine);
  }
  ranges.sort((a, b) => a.first - b.first);
  const seen = new Set<number>();
  const out: string[] = [];
  let base = '';
  for (const r of ranges) {
    if (seen.has(r.first)) continue;
    if (!base) base = indentOf(doc.lines[r.first]);
    for (let i = r.first; i <= r.last; i++) {
      if (seen.has(i)) continue;
      seen.add(i);
      out.push(reindent(doc.lines[i].text, base, ''));
    }
  }
  return out;
}
