import type { MappedItem, Rect, SvgMapping } from '@puml/mapping';

export interface Pt {
  x: number;
  y: number;
}

const area = (r: Rect) => r.w * r.h;
const inRect = (r: Rect, p: Pt, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/** Abstand eines Punkts zu einem SVG-Pfad/einer Linie (gesampelt, Koordinaten im lokalen System des Elements). */
export function distToGeometry(el: Element, p: Pt): number {
  const g = el as unknown as SVGGeometryElement;
  if (typeof g.getTotalLength !== 'function' || typeof g.getPointAtLength !== 'function') return Infinity;
  try {
    const len = g.getTotalLength();
    if (!isFinite(len) || len === 0) return Infinity;
    // Transformationen des Elements gegenüber dem Wurzel-SVG berücksichtigen
    const m = (g as unknown as SVGGraphicsElement).getCTM();
    const root = (g.ownerSVGElement as SVGSVGElement | null)?.getCTM();
    let toRoot: DOMMatrix | null = null;
    if (m && root) toRoot = root.inverse().multiply(m);
    const step = Math.max(4, len / 200);
    let best = Infinity;
    for (let s = 0; s <= len + step; s += step) {
      const q = g.getPointAtLength(Math.min(s, len));
      const x = toRoot ? toRoot.a * q.x + toRoot.c * q.y + toRoot.e : q.x;
      const y = toRoot ? toRoot.b * q.x + toRoot.d * q.y + toRoot.f : q.y;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < best) best = d;
    }
    return best;
  } catch {
    return Infinity;
  }
}

const EDGE_KINDS = new Set(['message', 'relation']);
const FRAME_KINDS = new Set(['fragment', 'box', 'container']);

/**
 * Trifft das oberste Element an Position `p` (SVG-Koordinaten). Kanten werden über den Abstand
 * zum Pfad bestimmt (Toleranz ≥ 8 px), sonst gewinnt das kleinste umschließende Rechteck (CV-04, CV-05).
 */
export function hitTest(mapping: SvgMapping, p: Pt, tol = 8): MappedItem | null {
  let bestEdge: { it: MappedItem; d: number } | null = null;
  let bestBox: { it: MappedItem; a: number } | null = null;
  for (const it of mapping.items.values()) {
    if (EDGE_KINDS.has(it.kind)) {
      let d = Infinity;
      for (const el of it.els) {
        const dd = distToGeometry(el, p);
        if (dd < d) d = dd;
      }
      // Bei Nachrichten zählt zusätzlich der Beschriftungstext (Rechteck)
      if (it.rect && inRect(it.rect, p, 2)) d = Math.min(d, it.kind === 'message' ? 0 : tol);
      if (d <= tol && (!bestEdge || d < bestEdge.d)) bestEdge = { it, d };
      continue;
    }
    if (!it.rect) continue;
    if (inRect(it.rect, p)) {
      // Rahmen (Fragmente/Container): nur treffen, wenn nichts Kleineres darin liegt – hier über die Fläche geregelt
      const a = area(it.rect) * (FRAME_KINDS.has(it.kind) ? 1 : 0.5);
      if (!bestBox || a < bestBox.a) bestBox = { it, a };
    }
  }
  return bestEdge?.it ?? bestBox?.it ?? null;
}

/** Elemente, deren Rechteck vollständig im Gummiband liegt oder es schneidet (CV-04, CV-05). */
export function rubberBand(mapping: SvgMapping, r: Rect): MappedItem[] {
  const out: MappedItem[] = [];
  for (const it of mapping.items.values()) {
    if (!it.rect || FRAME_KINDS.has(it.kind)) continue;
    const a = it.rect;
    if (a.x < r.x + r.w && a.x + a.w > r.x && a.y < r.y + r.h && a.y + a.h > r.y) out.push(it);
  }
  return out;
}

export const normRect = (a: Pt, b: Pt): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
});

/** Anfangs- und Endpunkt einer Kante (Pfad/Linie) in Wurzel-SVG-Koordinaten. */
export function edgeEndpoints(it: MappedItem): { a: Pt; b: Pt } | null {
  for (const el of it.els) {
    const g = el as unknown as SVGGeometryElement;
    if (typeof g.getTotalLength !== 'function') continue;
    try {
      const len = g.getTotalLength();
      if (!len) continue;
      const m = (g as unknown as SVGGraphicsElement).getCTM();
      const root = (g.ownerSVGElement as SVGSVGElement | null)?.getCTM();
      const toRoot = m && root ? root.inverse().multiply(m) : null;
      const conv = (q: DOMPoint): Pt =>
        toRoot
          ? { x: toRoot.a * q.x + toRoot.c * q.y + toRoot.e, y: toRoot.b * q.x + toRoot.d * q.y + toRoot.f }
          : { x: q.x, y: q.y };
      return { a: conv(g.getPointAtLength(0)), b: conv(g.getPointAtLength(len)) };
    } catch {
      /* nächstes Element */
    }
  }
  return null;
}
