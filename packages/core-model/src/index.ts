import { parseDocument, type CstDocument } from '@puml/core-parser';
import { buildClass } from './class';
import { buildSequence } from './sequence';
import type { BuiltModel, ModelError } from './types';

export * from './types';
export { walkSeq } from './sequence';
export { walkClass } from './class';

export function buildModel(doc: CstDocument, diagramIndex = 0): BuiltModel {
  const diagram = doc.diagrams[diagramIndex];
  const errors: ModelError[] = [];
  if (!diagram) {
    return { doc, diagram, diagramIndex, model: { type: 'other' }, errors };
  }
  for (const s of diagram.stmts) {
    if (s.error) errors.push({ line: s.firstLine, message: s.error });
  }
  if (diagram.endLine < 0) errors.push({ line: diagram.startLine, message: '@enduml fehlt' });
  let model: BuiltModel['model'];
  if (diagram.type === 'sequence') model = buildSequence(diagram, errors);
  else if (diagram.type === 'class') model = buildClass(diagram, errors);
  else model = { type: 'other' };
  return { doc, diagram, diagramIndex, model, errors };
}

export function parseAndBuild(text: string, diagramIndex = 0): BuiltModel {
  return buildModel(parseDocument(text), diagramIndex);
}
