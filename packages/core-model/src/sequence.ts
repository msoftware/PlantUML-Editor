import type { Diagram, Stmt } from '@puml/core-parser';
import type {
  Element,
  ModelError,
  SeqBox,
  SeqBranch,
  SeqContainer,
  SeqFragment,
  SeqItem,
  SeqLeaf,
  SeqParticipant,
  SequenceModel,
} from './types';

const LEAF_KINDS = new Set(['note', 'ref', 'divider', 'delay', 'space', 'activation', 'return']);

export function buildSequence(diagram: Diagram, errors: ModelError[]): SequenceModel {
  const root = { kind: 'root' as const, items: [] as SeqItem[] };
  const byId = new Map<string, Element>();
  const flat: Element[] = [];
  const participants: SeqParticipant[] = [];
  const pByName = new Map<string, SeqParticipant>();
  const counters: Record<string, number> = {};
  const nextId = (k: string) => `${k}:${(counters[k] = (counters[k] ?? 0) + 1)}`;
  const reg = <T extends Element>(e: T): T => {
    byId.set(e.id, e);
    flat.push(e);
    return e;
  };

  const touch = (name: string, line: number) => {
    if (!name || name === '[' || name === ']' || name.startsWith('[')) return;
    if (pByName.has(name)) return;
    const p = reg<SeqParticipant>({
      id: `p:${name}`,
      kind: 'participant',
      name,
      display: name,
      keyword: 'participant',
      firstUse: line,
      declared: false,
      firstLine: line,
      lastLine: line,
    });
    pByName.set(name, p);
    participants.push(p);
  };

  // Stapel der offenen Container
  type Frame = { container: SeqContainer; frag?: SeqFragment; box?: SeqBox };
  const stack: Frame[] = [{ container: root }];
  const top = () => stack[stack.length - 1];

  for (const s of diagram.stmts) {
    switch (s.kind) {
      case 'participant': {
        const name = s.id as string;
        const existing = pByName.get(name);
        if (existing && !existing.declared) {
          // implizit angelegt vor der Deklaration: Deklaration ergänzen
          Object.assign(existing, {
            display: s.display as string,
            keyword: s.keyword as string,
            decl: s,
            declared: true,
            firstLine: s.firstLine,
            lastLine: s.lastLine,
            stereotype: s.stereotype as string | undefined,
            color: s.color as string | undefined,
            order: s.order as number | undefined,
          });
          break;
        }
        if (existing) {
          errors.push({ line: s.firstLine, message: `Teilnehmer „${name}“ mehrfach deklariert` });
          break;
        }
        const p = reg<SeqParticipant>({
          id: `p:${name}`,
          kind: 'participant',
          name,
          display: s.display as string,
          keyword: s.keyword as string,
          decl: s,
          declared: true,
          firstUse: s.firstLine,
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          stereotype: s.stereotype as string | undefined,
          color: s.color as string | undefined,
          order: s.order as number | undefined,
        });
        pByName.set(name, p);
        participants.push(p);
        break;
      }
      case 'message': {
        touch(s.from as string, s.firstLine);
        touch(s.to as string, s.firstLine);
        const m = reg({
          id: nextId('m'),
          kind: 'message' as const,
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          stmt: s,
          from: s.from as string,
          to: s.to as string,
          arrow: s.arrow as string,
          label: (s.label as string | undefined) ?? '',
          parent: top().container,
        });
        top().container.items.push(m);
        break;
      }
      case 'fragment-start': {
        const frag: SeqFragment = {
          id: nextId('f'),
          kind: 'fragment',
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          keyword: s.keyword as string,
          cond: (s.cond as string) ?? '',
          branches: [],
          endLine: -1,
          parent: top().container,
        };
        const br: SeqBranch = {
          kind: 'branch',
          keyword: frag.keyword,
          cond: frag.cond,
          line: s.firstLine,
          stmt: s,
          items: [],
        };
        frag.branches.push(br);
        reg(frag);
        top().container.items.push(frag);
        stack.push({ container: br, frag });
        break;
      }
      case 'else': {
        const f = top();
        if (!f.frag) {
          errors.push({ line: s.firstLine, message: '„else“ ohne öffnendes Fragment' });
          break;
        }
        const br: SeqBranch = {
          kind: 'branch',
          keyword: s.keyword as string,
          cond: (s.cond as string) ?? '',
          line: s.firstLine,
          stmt: s,
          items: [],
        };
        f.frag.branches.push(br);
        f.container = br;
        break;
      }
      case 'box-start': {
        const box: SeqBox = {
          id: nextId('b'),
          kind: 'box',
          firstLine: s.firstLine,
          lastLine: s.lastLine,
          title: (s.arg as string) ?? '',
          items: [],
          parent: top().container,
        };
        reg(box);
        top().container.items.push(box);
        stack.push({ container: box, box });
        break;
      }
      case 'end':
      case 'box-end': {
        const f = top();
        const wantBox = s.kind === 'box-end';
        if (stack.length === 1 || (wantBox ? !f.box : !f.frag)) {
          errors.push({ line: s.firstLine, message: '„end“ ohne öffnenden Block' });
          break;
        }
        if (f.frag) {
          f.frag.endLine = s.firstLine;
          f.frag.lastLine = s.firstLine;
        } else if (f.box) {
          f.box.lastLine = s.firstLine;
        }
        stack.pop();
        break;
      }
      default: {
        if (LEAF_KINDS.has(s.kind)) {
          if (s.kind === 'activation') {
            touch(s.target as string, s.firstLine);
          } else if (s.kind === 'note' || s.kind === 'ref') {
            for (const t of (s.targets as { name: string }[] | undefined) ?? []) touch(t.name, s.firstLine);
          }
          const leaf = reg<SeqLeaf>({
            id: nextId(s.kind === 'activation' ? 'a' : s.kind === 'note' ? 'n' : s.kind[0] + s.kind[1]),
            kind: s.kind as SeqLeaf['kind'],
            firstLine: s.firstLine,
            lastLine: s.lastLine,
            stmt: s,
            parent: top().container,
          });
          top().container.items.push(leaf);
        }
      }
    }
  }
  for (let k = stack.length - 1; k > 0; k--) {
    const f = stack[k];
    const e = (f.frag ?? f.box)!;
    errors.push({ line: e.firstLine, message: 'Block ist nicht mit „end“ geschlossen' });
    e.readonly = true;
  }

  // Reihenfolge: explizites order, sonst Reihenfolge des Auftretens
  const idx = new Map(participants.map((p, i) => [p, i]));
  const sorted = [...participants].sort((a, b) => {
    const oa = a.order ?? (idx.get(a)! + 1) * 10;
    const ob = b.order ?? (idx.get(b)! + 1) * 10;
    return oa !== ob ? oa - ob : idx.get(a)! - idx.get(b)!;
  });
  return { type: 'sequence', participants: sorted, root, byId, flat };
}

/** Alle Nachrichten/Blätter eines Containers, flach und rekursiv in Textreihenfolge. */
export function walkSeq(
  items: SeqItem[],
  visit: (i: SeqItem, parent: SeqContainer) => void,
  parent: SeqContainer,
): void {
  for (const it of items) {
    visit(it, parent);
    if (it.kind === 'fragment') for (const b of it.branches) walkSeq(b.items, visit, b);
    else if (it.kind === 'box') walkSeq(it.items, visit, it);
  }
}

export function branchesOf(c: SeqContainer): SeqItem[] {
  return c.items;
}

export type { Stmt };
