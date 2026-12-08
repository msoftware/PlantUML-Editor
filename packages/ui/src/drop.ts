import type {
  BuiltModel,
  ClassModel,
  ClsContainer,
  SeqContainer,
  SeqFragment,
  SeqItem,
  SequenceModel,
} from '@puml/core-model';
import type { ContainerRef, InsertPos } from '@puml/core-edit';
import type { MappedItem, Rect, SvgMapping } from '@puml/mapping';

export const contains = (r: Rect | null, x: number, y: number, pad = 0) =>
  !!r && x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

const cy = (r: Rect) => r.y + r.h / 2;

function refOf(m: SequenceModel, c: SeqContainer): ContainerRef {
  if (c.kind === 'root') return { type: 'root' };
  if (c.kind === 'box') return { type: 'box', id: c.id };
  for (const e of m.flat) {
    if (e.kind === 'fragment') {
      const i = e.branches.indexOf(c);
      if (i >= 0) return { type: 'branch', fragId: e.id, branch: i };
    }
  }
  return { type: 'root' };
}

function parentOf(it: SeqItem): SeqContainer {
  return it.parent;
}

function ownerFragment(m: SequenceModel, c: SeqContainer): SeqFragment | undefined {
  if (c.kind !== 'branch') return undefined;
  return m.flat.find((e): e is SeqFragment => e.kind === 'fragment' && e.branches.includes(c));
}

/** Fragment, in dessen Verschachtelung `it` liegt (äußerstes zuerst). */
function ancestorFragments(m: SequenceModel, it: SeqItem): SeqFragment[] {
  const out: SeqFragment[] = [];
  let c: SeqContainer = parentOf(it);
  while (c.kind !== 'root') {
    if (c.kind === 'branch') {
      const f = ownerFragment(m, c);
      if (!f) break;
      out.unshift(f);
      c = f.parent;
    } else {
      c = c.parent;
    }
  }
  return out;
}

/**
 * Bestimmt die Einfügeposition (Container + Index) für eine vertikale Position im Sequenzdiagramm.
 * Die Position gilt „vor dem ersten abgebildeten Element, dessen Mitte unterhalb von y liegt“;
 * ein Fragment, das erst unterhalb von y beginnt, zählt als Ganzes.
 */
export function sequenceSlot(
  built: BuiltModel,
  mapping: SvgMapping,
  x: number,
  y: number,
  exclude: Set<string> = new Set(),
): InsertPos {
  return sequenceSlotAt(built, mapping, x, y, exclude).pos;
}

/** Wie `sequenceSlot`, liefert zusätzlich die y-Koordinate der Einfügemarke. */
export function sequenceSlotAt(
  built: BuiltModel,
  mapping: SvgMapping,
  x: number,
  y: number,
  exclude: Set<string> = new Set(),
): { pos: InsertPos; y: number } {
  const m = built.model as SequenceModel;
  const rows = m.flat
    .filter((e): e is SeqItem => e.kind !== 'participant' && e.kind !== 'box')
    .filter((e) => !exclude.has(e.id))
    .map((e) => ({ e, it: mapping.items.get(e.id) }))
    .filter((r): r is { e: SeqItem; it: MappedItem & { rect: Rect } } => !!r.it?.rect && r.e.kind !== 'fragment');
  let next: SeqItem | undefined;
  let prev: SeqItem | undefined;
  for (const r of rows) {
    if (cy(r.it.rect) > y) {
      next = r.e;
      break;
    }
    prev = r.e;
  }
  const frameRect = (f: SeqFragment) => mapping.items.get(f.id)?.rect ?? null;
  const rectOf = (e?: SeqItem) => (e ? (mapping.items.get(e.id)?.rect ?? null) : null);
  const top0 = mapping.lifelines.length ? Math.min(...mapping.lifelines.map((l) => l.y1)) + 30 : 0;
  const lineY = (() => {
    const pr = rectOf(prev);
    const nr = rectOf(next);
    if (pr && nr) return (pr.y + pr.h + nr.y) / 2;
    if (nr) return Math.max(top0, nr.y - 8);
    if (pr) return pr.y + pr.h + 10;
    return top0;
  })();
  if (next) {
    // liegt `next` in einem Fragment, das erst unter y beginnt, wird davor eingefügt
    for (const f of ancestorFragments(m, next)) {
      const r = frameRect(f);
      if (r && r.y > y) {
        const c = parentOf(f);
        return { pos: { container: refOf(m, c), index: c.items.indexOf(f) }, y: lineY };
      }
    }
    const c = parentOf(next);
    return { pos: { container: refOf(m, c), index: c.items.indexOf(next) }, y: lineY };
  }
  // unterhalb aller Elemente: innerstes Fragment suchen, das y enthält
  let target: SeqFragment | undefined;
  for (const e of m.flat) {
    if (e.kind !== 'fragment' || exclude.has(e.id)) continue;
    const r = frameRect(e);
    if (contains(r, x, y) && (!target || e.firstLine > target.firstLine)) target = e;
  }
  if (target) {
    let branch = target.branches.length - 1;
    if (prev) {
      const idx = target.branches.findIndex((b) => containsItem(b, prev!));
      if (idx >= 0) branch = idx;
    }
    return {
      pos: { container: { type: 'branch', fragId: target.id, branch }, index: target.branches[branch].items.length },
      y: lineY,
    };
  }
  return { pos: { container: { type: 'root' }, index: m.root.items.length }, y: lineY };
}

function containsItem(c: SeqContainer, it: SeqItem): boolean {
  if (c.items.includes(it)) return true;
  return c.items.some(
    (x) =>
      (x.kind === 'fragment' && x.branches.some((b) => containsItem(b, it))) ||
      (x.kind === 'box' && containsItem(x, it)),
  );
}

/** Index unter den Teilnehmern für eine horizontale Position (SQ-01/SQ-02). */
export function participantIndexAt(mapping: SvgMapping, x: number, exceptName?: string): number {
  const ls = mapping.lifelines.filter((l) => l.name !== exceptName).sort((a, b) => a.x - b.x);
  let i = 0;
  while (i < ls.length && ls[i].x < x) i++;
  return i;
}

/** Nächste Lebenslinie zu einer x-Position (für Verbindungen), innerhalb von `maxDist`. */
export function nearestLifeline(mapping: SvgMapping, x: number, maxDist = 40) {
  let best: { name: string; x: number } | undefined;
  for (const l of mapping.lifelines) {
    const d = Math.abs(l.x - x);
    if (d <= maxDist && (!best || d < Math.abs(best.x - x))) best = l;
  }
  return best;
}

/** Container, in dessen Rahmen der Punkt liegt (innerster zuerst); Fallback Wurzel (CL-01/CL-02). */
export function classContainerAt(
  built: BuiltModel,
  mapping: SvgMapping,
  x: number,
  y: number,
  exclude?: ClsContainer,
): ClsContainer {
  const m = built.model as ClassModel;
  let best: ClsContainer = m.root;
  let bestArea = Infinity;
  for (const e of m.flat) {
    if (e.kind !== 'container' || e === exclude) continue;
    const r = mapping.items.get(e.id)?.rect;
    if (r && contains(r, x, y) && r.w * r.h < bestArea) {
      best = e;
      bestArea = r.w * r.h;
    }
  }
  return best;
}
