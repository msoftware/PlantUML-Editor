import type { Diagram } from '@puml/core-parser';
import type { ClassModel, ClsClassifier, ClsContainer, ClsRelation, Element, ModelError } from './types';

const QUALIFYING = new Set(['package', 'namespace', 'rectangle', 'folder', 'frame', 'node', 'cloud', 'database']);

export function buildClass(diagram: Diagram, errors: ModelError[]): ClassModel {
  const byId = new Map<string, Element>();
  const flat: Element[] = [];
  const classifiers: ClsClassifier[] = [];
  const relations: ClsRelation[] = [];
  const counters: Record<string, number> = {};
  const nextId = (k: string) => `${k}:${(counters[k] = (counters[k] ?? 0) + 1)}`;
  const reg = <T extends Element>(e: T): T => {
    byId.set(e.id, e);
    flat.push(e);
    return e;
  };
  const root: ClsContainer = {
    id: 'c:root',
    kind: 'container',
    keyword: 'root',
    name: '',
    qualified: '',
    firstLine: diagram.startLine,
    lastLine: diagram.endLine,
    endLine: diagram.endLine,
    children: [],
  };
  let cur = root;
  const byQualified = new Map<string, ClsClassifier>();

  const qual = (c: ClsContainer, name: string) => (c.qualified ? `${c.qualified}.${name}` : name);

  const findOrImplicit = (name: string, line: number): ClsClassifier | undefined => {
    if (!name) return undefined;
    const direct = byQualified.get(qual(cur, name)) ?? byQualified.get(name);
    if (direct) return direct;
    for (const c of classifiers) if (c.name === name) return c;
    const c = reg<ClsClassifier>({
      id: `k:${name}`,
      kind: 'classifier',
      name,
      qualified: qual(cur, name),
      display: name,
      keyword: 'class',
      declared: false,
      members: [],
      hasBody: false,
      firstLine: line,
      lastLine: line,
      parent: cur,
    });
    classifiers.push(c);
    byQualified.set(c.qualified, c);
    return c;
  };

  for (const s of diagram.stmts) {
    switch (s.kind) {
      case 'container-start': {
        const name = (s.id as string | undefined) ?? '';
        const kw = s.keyword as string;
        const c: ClsContainer = {
          id: nextId('c'),
          kind: 'container',
          keyword: kw,
          name,
          qualified: QUALIFYING.has(kw) && name ? qual(cur, name) : cur.qualified,
          stmt: s,
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          endLine: -1,
          children: [],
          parent: cur,
        };
        reg(c);
        cur.children.push(c);
        cur = c;
        break;
      }
      case 'container-end': {
        if (!cur.parent) {
          errors.push({ line: s.firstLine, message: '„}“ ohne öffnenden Container' });
          break;
        }
        cur.endLine = cur.lastLine = s.firstLine;
        cur = cur.parent;
        break;
      }
      case 'classifier': {
        const name = s.id as string;
        const existing = byQualified.get(qual(cur, name));
        if (existing?.declared) {
          errors.push({ line: s.firstLine, message: `„${name}“ mehrfach deklariert` });
        }
        const members = ((s.members as { line: number; text: string; kind: string }[] | undefined) ?? []).slice();
        const c: ClsClassifier = {
          id: `k:${qual(cur, name)}`,
          kind: 'classifier',
          name,
          qualified: qual(cur, name),
          display: s.display as string,
          keyword: s.keyword as string,
          stmt: s,
          declared: true,
          members,
          hasBody: (s.bodyOpenLine as number) >= 0,
          stereotype: s.stereotype as string | undefined,
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          parent: cur,
          readonly: !!s.error,
        };
        if (existing && !existing.declared) {
          // vorher implizit verwendet: ersetzen
          const i = classifiers.indexOf(existing);
          classifiers[i] = c;
          flat.splice(flat.indexOf(existing), 1);
        } else classifiers.push(c);
        reg(c);
        byQualified.set(c.qualified, c);
        cur.children.push(c);
        break;
      }
      case 'relation': {
        const a = findOrImplicit(s.from as string, s.firstLine);
        const b = findOrImplicit(s.to as string, s.firstLine);
        const r = reg<ClsRelation>({
          id: nextId('r'),
          kind: 'relation',
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          stmt: s,
          from: s.from as string,
          to: s.to as string,
          fromClass: a,
          toClass: b,
          parent: cur,
        });
        relations.push(r);
        cur.children.push(r);
        break;
      }
      case 'note': {
        const tn = (s.targets as { name: string }[] | undefined)?.[0]?.name;
        const n = reg({
          id: nextId('n'),
          kind: 'cnote' as const,
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          stmt: s,
          targetClass: tn ? findOrImplicit(tn, s.firstLine) : undefined,
          parent: cur,
        });
        cur.children.push(n);
        break;
      }
      case 'member-line': {
        const owner = findOrImplicit(s.owner as string, s.firstLine);
        owner?.members.push({ line: s.firstLine, text: (s.text as string) ?? '', kind: 'attribute' });
        break;
      }
      default:
    }
  }
  for (let c: ClsContainer | undefined = cur; c && c.parent; c = c.parent) {
    errors.push({ line: c.firstLine, message: 'Container nicht mit „}“ geschlossen' });
    c.readonly = true;
  }
  return { type: 'class', root, classifiers, relations, byId, flat };
}

export function walkClass(c: ClsContainer, visit: (e: Element, parent: ClsContainer) => void): void {
  for (const ch of c.children) {
    visit(ch, c);
    if (ch.kind === 'container') walkClass(ch, visit);
  }
}
