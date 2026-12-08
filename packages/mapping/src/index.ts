import type {
  BuiltModel,
  ClassModel,
  ClsClassifier,
  Element as ModelElement,
  SeqFragment,
  SeqLeaf,
  SequenceModel,
} from '@puml/core-model';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MappedItem {
  /** ID des Modellelements (z. B. `m:3`, `p:Bob`, `k:A`). */
  id: string;
  kind: string;
  /** SVG-Elemente, die zu dem Element gehören (Hover/Hervorhebung). */
  els: Element[];
  /** Begrenzung in SVG-Koordinaten (null, wenn nicht ermittelbar, z. B. ohne Layout). */
  rect: Rect | null;
  /** Wie die Zuordnung entstand: Metadaten oder Heuristik (SY-41). */
  via: 'meta' | 'heuristic';
}

export interface Lifeline {
  name: string;
  x: number;
  y1: number;
  y2: number;
  head: Rect | null;
}

export interface MemberBox {
  classId: string;
  line: number;
  rect: Rect | null;
}

export interface SvgMapping {
  items: Map<string, MappedItem>;
  lifelines: Lifeline[];
  members: MemberBox[];
  /** Modellelemente ohne Zuordnung (SY-42, Entwicklermodus). */
  unmapped: { id: string; kind: string; line: number }[];
  /** SVG-Elemente mit Metadaten, die keinem Modellelement entsprechen. */
  orphans: string[];
  /** Zeilenversatz: SVG-`data-source-line` + offset = Dokumentzeile. */
  lineOffset: number;
}

const bbox = (el: Element): Rect | null => {
  const g = el as unknown as SVGGraphicsElement;
  if (typeof g.getBBox !== 'function') return null;
  try {
    const b = g.getBBox();
    if (b.width === 0 && b.height === 0) return null;
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  } catch {
    return null;
  }
};

export const union = (rs: (Rect | null)[]): Rect | null => {
  const r = rs.filter((x): x is Rect => !!x);
  if (r.length === 0) return null;
  const x1 = Math.min(...r.map((a) => a.x));
  const y1 = Math.min(...r.map((a) => a.y));
  const x2 = Math.max(...r.map((a) => a.x + a.w));
  const y2 = Math.max(...r.map((a) => a.y + a.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
};

const textOf = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

export function buildMapping(svg: Element, built: BuiltModel): SvgMapping {
  const lineOffset = built.diagram?.startLine ?? 0;
  const map: SvgMapping = { items: new Map(), lifelines: [], members: [], unmapped: [], orphans: [], lineOffset };
  if (!svg || !built.diagram) return map;
  if (built.model.type === 'sequence') mapSequence(svg, built, built.model, map);
  else if (built.model.type === 'class') mapClass(svg, built, built.model, map);
  return map;
}

function add(map: SvgMapping, id: string, kind: string, els: Element[], via: MappedItem['via'] = 'meta') {
  const cur = map.items.get(id);
  if (cur) {
    cur.els.push(...els);
    cur.rect = union([cur.rect, ...els.map(bbox)]);
    return cur;
  }
  const item: MappedItem = { id, kind, els: [...els], rect: union(els.map(bbox)), via };
  map.items.set(id, item);
  return item;
}

// ------------------------------------------------------------------ Sequenz

function mapSequence(svg: Element, built: BuiltModel, m: SequenceModel, map: SvgMapping) {
  const off = map.lineOffset;
  const byLine = new Map<number, ModelElement>();
  for (const e of m.flat) if (e.kind === 'message') byLine.set(e.firstLine, e);

  // Teilnehmer: über data-qualified-name (Bezeichner); Fallback über Deklarationszeile
  const pByName = new Map(m.participants.map((p) => [p.name, p]));
  const pByLine = new Map<number, (typeof m.participants)[number]>();
  for (const p of m.participants) pByLine.set(p.declared && p.decl ? p.decl.firstLine : p.firstUse, p);
  const heads = new Map<string, Element[]>();
  for (const g of svg.querySelectorAll('g.participant, g.participant-lifeline')) {
    const qn = g.getAttribute('data-qualified-name') ?? '';
    const srcLine = g.getAttribute('data-source-line');
    let p = pByName.get(qn);
    if (!p && srcLine !== null) p = pByLine.get(Number(srcLine) + off);
    if (!p) {
      map.orphans.push(`participant ${qn}`);
      continue;
    }
    const arr = heads.get(p.name) ?? [];
    arr.push(g);
    heads.set(p.name, arr);
  }
  for (const [name, els] of heads) {
    const p = pByName.get(name)!;
    const item = add(map, p.id, 'participant', els);
    const head = els.find((e) => e.classList.contains('participant-head'));
    const life = els.find((e) => e.classList.contains('participant-lifeline'));
    const line = life?.querySelector('line');
    const hb = head ? bbox(head) : null;
    if (line) {
      const x = Number(line.getAttribute('x1'));
      map.lifelines.push({
        name,
        x,
        y1: Number(line.getAttribute('y1')),
        y2: Number(line.getAttribute('y2')),
        head: hb,
      });
      if (hb) item.rect = hb;
    }
  }

  for (const g of svg.querySelectorAll('g.message[data-source-line]')) {
    const line = Number(g.getAttribute('data-source-line')) + off;
    const e = byLine.get(line);
    if (!e) {
      map.orphans.push(`message line ${line + 1}`);
      continue;
    }
    add(map, e.id, 'message', [g]);
  }

  mapSequenceHeuristics(svg, m, map);

  for (const e of m.flat) {
    if (map.items.has(e.id)) continue;
    if (e.kind === 'participant' || e.kind === 'message' || e.kind === 'fragment' || e.kind === 'note') {
      map.unmapped.push({ id: e.id, kind: e.kind, line: e.firstLine });
    }
  }
  void built;
}

/** Fragmente und Notizen tragen im SVG keine Metadaten: Zuordnung über Reihenfolge und Text (SY-41 Fallback). */
function mapSequenceHeuristics(svg: Element, m: SequenceModel, map: SvgMapping) {
  const all = [...svg.querySelectorAll('rect, path, text')];
  // Fragmente: Rahmen (transparente Füllung, Strichstärke 1.5) gefolgt vom fettgedruckten Schlüsselwort
  const frames: { rect: Element; kw: string }[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (
      el.tagName === 'rect' &&
      el.getAttribute('stroke-width') === '1.5' &&
      /^#0{6,8}$|^none$/i.test(el.getAttribute('fill') ?? '') &&
      !el.closest('g.participant')
    ) {
      const next = all
        .slice(i + 1, i + 4)
        .find((t) => t.tagName === 'text' && t.getAttribute('font-weight') === 'bold');
      if (next) frames.push({ rect: el, kw: textOf(next) });
    }
  }
  const frags = m.flat.filter((e): e is SeqFragment => e.kind === 'fragment').sort((a, b) => a.firstLine - b.firstLine);
  if (
    frames.length === frags.length &&
    frames.every(
      (f, i) => f.kw === frags[i].keyword || (f.kw === 'group' && frags[i].keyword === 'group') || f.kw.length > 0,
    )
  ) {
    // Reihenfolge der Rahmen im SVG entspricht der Reihenfolge der Fragmente im Text (außen vor innen)
    frames.forEach((f, i) => add(map, frags[i].id, 'fragment', [f.rect], 'heuristic'));
  }
  // Notizen: gelbe Pfeil-Pfad-Formen (Standardfarbe) in Reihenfolge
  const notes = m.flat.filter((e): e is SeqLeaf => e.kind === 'note').sort((a, b) => a.firstLine - b.firstLine);
  // Jede Notiz besteht aus zwei Pfaden (Körper + Ecke): paarweise zusammenfassen
  const bodies = [...svg.querySelectorAll('path[fill="#FEFFDD"]')].filter((_, i) => i % 2 === 0);
  if (bodies.length === notes.length) bodies.forEach((p, i) => add(map, notes[i].id, 'note', [p], 'heuristic'));
}

// ------------------------------------------------------------------ Klasse

const stripMember = (t: string) =>
  t
    .replace(/\{(static|abstract|classifier)\}/g, '')
    .replace(/^[\s+\-#~]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

function mapClass(svg: Element, built: BuiltModel, m: ClassModel, map: SvgMapping) {
  const off = map.lineOffset;
  const byQ = new Map<string, ClsClassifier>();
  for (const c of m.classifiers) if (!byQ.has(c.qualified)) byQ.set(c.qualified, c);
  const rel = new Map<number, string>();
  for (const r of m.relations) rel.set(r.firstLine, r.id);
  const contByLine = new Map<number, string>();
  for (const e of m.flat) if (e.kind === 'container' && e.stmt) contByLine.set(e.firstLine, e.id);

  for (const g of svg.querySelectorAll('g.entity')) {
    const qn = g.getAttribute('data-qualified-name') ?? '';
    const c = byQ.get(qn);
    if (!c) {
      map.orphans.push(`entity ${qn}`);
      continue;
    }
    add(map, c.id, 'classifier', [g]);
    mapMembers(g, c, map);
  }
  for (const g of svg.querySelectorAll('g.cluster')) {
    const line = Number(g.getAttribute('data-source-line')) + off;
    const id = contByLine.get(line);
    if (!id) {
      map.orphans.push(`cluster line ${line + 1}`);
      continue;
    }
    add(map, id, 'container', [g]);
  }
  for (const g of svg.querySelectorAll('g.link')) {
    const line = Number(g.getAttribute('data-source-line')) + off;
    const id = rel.get(line);
    if (!id) {
      map.orphans.push(`link line ${line + 1}`);
      continue;
    }
    add(map, id, 'relation', [g]);
  }
  for (const e of m.flat) {
    if (map.items.has(e.id)) continue;
    if (
      e.kind === 'classifier' ||
      e.kind === 'relation' ||
      (e.kind === 'container' && e.id !== 'c:root' && e.stmt && e.keyword !== 'together')
    ) {
      map.unmapped.push({ id: e.id, kind: e.kind, line: e.firstLine });
    }
  }
  void built;
}

function mapMembers(g: Element, c: ClsClassifier, map: SvgMapping) {
  const real = c.members.filter((x) => x.kind === 'attribute' || x.kind === 'method');
  if (real.length === 0) return;
  const texts = [...g.querySelectorAll(':scope > text')].filter((t) => t.getAttribute('font-family') !== 'monospace');
  // das erste (nicht-monospace) Textelement ist der Klassenname; danach folgen die Mitglieder
  const candidates = texts.slice(1);
  const used = new Set<Element>();
  for (const mem of real) {
    const want = stripMember(mem.text);
    const t = candidates.find((el) => !used.has(el) && stripMember(textOf(el)) === want);
    if (t) {
      used.add(t);
      map.members.push({ classId: c.id, line: mem.line, rect: bbox(t) });
    }
  }
}

export { buildMapping as default };
