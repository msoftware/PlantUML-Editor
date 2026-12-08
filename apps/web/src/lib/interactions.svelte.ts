import type { ClassModel, ClsClassifier, SequenceModel } from '@puml/core-model';
import type { Command } from '@puml/core-edit';
import type { Rect } from '@puml/mapping';
import { classContainerAt, nearestLifeline, participantIndexAt, sequenceSlotAt, type PaletteItem } from '@puml/ui';
import type { AppState } from './state.svelte';
import { edgeEndpoints, hitTest, type Pt } from './hit';

export type Indicator =
  | { kind: 'vline'; x: number; y1: number; y2: number }
  | { kind: 'hline'; y: number; x1: number; x2: number }
  | { kind: 'rect'; r: Rect; ok: boolean }
  | { kind: 'arrow'; a: Pt; b: Pt; ok: boolean };

type Gesture =
  | { kind: 'palette'; item: PaletteItem }
  | { kind: 'move-items'; ids: string[] }
  | { kind: 'move-participant'; name: string }
  | { kind: 'move-class'; id: string }
  | { kind: 'move-member'; classId: string; line: number }
  | { kind: 'end-handle'; id: string; end: 'from' | 'to'; domain: 'sequence' | 'class' }
  | { kind: 'connect-seq'; from: string }
  | { kind: 'connect-cls'; from: string };

interface Drop {
  cmd: Command | null;
  indicator: Indicator[];
  label?: string;
}

const THRESHOLD = 4;

/** Name, mit dem eine Klasse in neuen Beziehungen angesprochen wird (qualifiziert nur bei Mehrdeutigkeit). */
export function refName(m: ClassModel, c: ClsClassifier): string {
  const same = m.classifiers.filter((k) => k.name === c.name).length;
  return same > 1 ? c.qualified : c.name;
}

/** Zustandsautomat für Ziehen und Ablegen (Palette, Verschieben, Verbinden). */
export class Interactions {
  gesture = $state.raw<Gesture | null>(null);
  active = $state(false);
  indicators = $state.raw<Indicator[]>([]);
  hint = $state('');
  /** Aktives Beziehungswerkzeug (Klassendiagramm): Pfeil, solange gesetzt. */
  tool = $state<{ arrow: string } | null>(null);
  stage: HTMLElement | null = null;
  getZoom = () => 1;
  private start: Pt = { x: 0, y: 0 };
  private startClient: Pt = { x: 0, y: 0 };
  private last: Pt = { x: 0, y: 0 };
  private drop: Drop | null = null;
  /** Geisterbild der Palette (Bildschirmkoordinaten). */
  ghost = $state<{ x: number; y: number; icon: string; label: string } | null>(null);

  constructor(private app: AppState) {}

  private toSvg(c: { clientX: number; clientY: number }): Pt {
    const r = this.stage!.getBoundingClientRect();
    const z = this.getZoom();
    return { x: (c.clientX - r.left) / z, y: (c.clientY - r.top) / z };
  }
  private overStage(c: { clientX: number; clientY: number }): boolean {
    if (!this.stage) return false;
    const r = this.stage.parentElement!.parentElement!.getBoundingClientRect();
    return c.clientX >= r.left && c.clientX <= r.right && c.clientY >= r.top && c.clientY <= r.bottom;
  }

  // ------------------------------------------------------------------ Start

  /** Ziehen eines Palettenelements (PL-03). */
  startPalette(item: PaletteItem, ev: PointerEvent, label: string): void {
    this.begin({ kind: 'palette', item }, ev, false);
    this.ghost = { x: ev.clientX, y: ev.clientY, icon: item.icon, label };
    const move = (e: PointerEvent) => this.move(e);
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      this.up(e);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  /** Tastaturalternative zum Ziehen: Element am Ende des Diagramms einfügen (bzw. Werkzeug aktivieren). */
  insertFromPalette(item: PaletteItem): void {
    const app = this.app;
    const a = item.action;
    if (a.kind === 'cls-relation') {
      this.tool = { arrow: a.arrow };
      app.toast(app.t('cv.relationTool'));
      return;
    }
    const m = app.built.model;
    let cmd: Command | null = null;
    if (m.type === 'sequence') {
      const S = (cmd: import('@puml/core-edit').SeqCommand): Command => ({ domain: 'sequence', cmd });
      const pos = { container: { type: 'root' as const }, index: m.root.items.length };
      const names = m.participants.map((p) => p.name);
      if (a.kind === 'seq-participant') cmd = S({ type: 'AddParticipant', keyword: a.keyword });
      else if (a.kind === 'seq-message' && names.length >= 2)
        cmd = S({
          type: 'AddMessage',
          from: names[names.length - 2],
          to: names[names.length - 1],
          arrow: a.arrow,
          pos,
        });
      else if (a.kind === 'seq-fragment') cmd = S({ type: 'AddFragment', keyword: a.keyword, cond: 'Bedingung', pos });
      else if (a.kind === 'seq-note' && names.length)
        cmd = S({ type: 'AddNote', pos, position: a.position, targets: [names[names.length - 1]], text: 'Notiz' });
      else if (a.kind === 'seq-divider') cmd = S({ type: 'AddDivider', pos, text: 'Abschnitt' });
      else if (a.kind === 'seq-ref' && names.length)
        cmd = S({ type: 'AddRef', pos, targets: names.slice(-2), text: 'Referenz' });
      else if (a.kind === 'seq-simple') cmd = S({ type: 'Paste', lines: [a.text], pos });
    } else if (m.type === 'class') {
      const K = (cmd: import('@puml/core-edit').ClassCommand): Command => ({ domain: 'class', cmd });
      if (a.kind === 'cls-classifier') cmd = K({ type: 'AddClassifier', keyword: a.keyword });
      else if (a.kind === 'cls-container') cmd = K({ type: 'AddContainer', keyword: a.keyword });
      else if (a.kind === 'cls-note') cmd = K({ type: 'AddNote', text: 'Notiz' });
    }
    if (!cmd) {
      app.toast(app.t('toast.invalidDrop'), 'error');
      return;
    }
    this.commit({ cmd, indicator: [] });
  }

  /** Beginn einer Geste auf der Zeichenfläche. Gibt true zurück, wenn eine Geste vorbereitet wurde. */
  down(ev: PointerEvent, p: Pt): boolean {
    const app = this.app;
    const map = app.mapping;
    if (!map || !app.interactive) return false;
    const m = app.built.model;
    // Endpunkt-Griffe der ausgewählten Kante
    if (app.selection.length === 1) {
      const it = map.items.get(app.selection[0]);
      if (it && (it.kind === 'message' || it.kind === 'relation')) {
        const ep = edgeEndpoints(it);
        if (ep) {
          const da = Math.hypot(p.x - ep.a.x, p.y - ep.a.y);
          const db = Math.hypot(p.x - ep.b.x, p.y - ep.b.y);
          if (Math.min(da, db) <= 10) {
            this.begin(
              {
                kind: 'end-handle',
                id: it.id,
                end: da <= db ? 'from' : 'to',
                domain: it.kind === 'message' ? 'sequence' : 'class',
              },
              ev,
              true,
              p,
            );
            return true;
          }
        }
      }
    }
    // Schnellverbinder (Klassendiagramm): Griff am rechten Rand der ausgewählten Klasse oder aktives Werkzeug
    if (m.type === 'class') {
      const hit = hitTest(map, p);
      if (this.tool && hit?.kind === 'classifier') {
        this.begin({ kind: 'connect-cls', from: hit.id }, ev, true, p);
        return true;
      }
      if (app.selection.length === 1) {
        const it = map.items.get(app.selection[0]);
        if (it?.kind === 'classifier' && it.rect) {
          const h = { x: it.rect.x + it.rect.w + 10, y: it.rect.y + it.rect.h / 2 };
          if (Math.hypot(p.x - h.x, p.y - h.y) <= 9) {
            this.begin({ kind: 'connect-cls', from: it.id }, ev, true, p);
            return true;
          }
        }
      }
      // Mitglieder einer ausgewählten Klasse verschieben (CL-05)
      if (hit?.kind === 'classifier' && app.selection.includes(hit.id)) {
        const mb = map.members.find(
          (b) =>
            b.classId === hit.id &&
            b.rect &&
            p.y >= b.rect.y &&
            p.y <= b.rect.y + b.rect.h &&
            p.x >= b.rect.x &&
            p.x <= b.rect.x + b.rect.w,
        );
        if (mb) {
          this.begin({ kind: 'move-member', classId: hit.id, line: mb.line }, ev, true, p);
          return true;
        }
      }
      if (hit?.kind === 'classifier') {
        if (!app.selection.includes(hit.id)) app.selection = [hit.id];
        this.begin({ kind: 'move-class', id: hit.id }, ev, true, p);
        return true;
      }
      return false;
    }
    if (m.type === 'sequence') {
      const hit = hitTest(map, p);
      if (!hit) {
        // Lebenslinie greifen: neue Nachricht ziehen (SQ-08)
        const ll = map.lifelines.find((l) => Math.abs(l.x - p.x) <= 6 && p.y >= l.y1 && p.y <= l.y2);
        if (ll) {
          this.begin({ kind: 'connect-seq', from: ll.name }, ev, true, p);
          return true;
        }
        return false;
      }
      if (hit.kind === 'participant') {
        const name = hit.id.slice(2);
        if (!app.selection.includes(hit.id)) app.selection = [hit.id];
        this.begin({ kind: 'move-participant', name }, ev, true, p);
        return true;
      }
      const ids = app.selection.includes(hit.id)
        ? app.selection.filter((id) => m.byId.get(id)?.kind !== 'participant')
        : [hit.id];
      if (!app.selection.includes(hit.id)) app.selection = [hit.id];
      if (ids.length) {
        this.begin({ kind: 'move-items', ids }, ev, true, p);
        return true;
      }
    }
    return false;
  }

  private begin(g: Gesture, ev: PointerEvent, onCanvas: boolean, p?: Pt): void {
    this.gesture = g;
    this.active = false;
    this.startClient = { x: ev.clientX, y: ev.clientY };
    this.start = p ?? { x: 0, y: 0 };
    this.last = this.start;
    this.drop = null;
    this.indicators = [];
    if (g.kind === 'palette') this.active = true;
    void onCanvas;
  }

  // ------------------------------------------------------------------ Bewegen

  move(ev: PointerEvent): boolean {
    const g = this.gesture;
    if (!g) return false;
    if (!this.active) {
      if (Math.hypot(ev.clientX - this.startClient.x, ev.clientY - this.startClient.y) < THRESHOLD) return true;
      this.active = true;
    }
    if (this.ghost) this.ghost = { ...this.ghost, x: ev.clientX, y: ev.clientY };
    if (g.kind === 'palette' && !this.overStage(ev)) {
      this.drop = null;
      this.indicators = [];
      return true;
    }
    this.last = this.toSvg(ev);
    this.drop = this.compute(g, this.last);
    this.indicators = this.drop.indicator;
    this.hint = this.drop.label ?? '';
    return true;
  }

  // ------------------------------------------------------------------ Loslassen

  /** Gibt true zurück, wenn eine Geste (auch ein Abbruch) behandelt wurde; false bei einem einfachen Klick. */
  up(ev: PointerEvent): boolean {
    const g = this.gesture;
    if (!g) return false;
    const wasActive = this.active;
    const drop = this.drop;
    const onStage = this.overStage(ev);
    this.reset();
    if (g.kind === 'palette') {
      if (!wasActive || !onStage) return true;
      if (g.item.action.kind === 'cls-relation') {
        this.tool = { arrow: g.item.action.arrow };
        this.app.toast(this.app.t('cv.relationTool'));
        return true;
      }
      this.commit(drop);
      return true;
    }
    if (!wasActive) return false; // Klick
    this.commit(drop);
    return true;
  }

  /** Esc: Geste ohne Änderung abbrechen (CV-10). */
  cancel(): boolean {
    if (!this.gesture && !this.tool) return false;
    const had = !!this.gesture;
    this.reset();
    if (!had) this.tool = null;
    return true;
  }

  private reset() {
    this.gesture = null;
    this.active = false;
    this.indicators = [];
    this.ghost = null;
    this.drop = null;
    this.hint = '';
  }

  private commit(d: Drop | null): void {
    if (!d?.cmd) {
      if (d === null) return;
      return;
    }
    const r = this.app.run(d.cmd);
    if (r.ok && r.focusOffset !== undefined) {
      // Neu angelegtes Element auswählen. Der Fokus bleibt auf der Zeichenfläche (kein Fokusraub durch den
      // Texteditor); die Textzeile wird über die Auswahl-Synchronisation (SY-30) markiert.
      // focusOffset zeigt je nach Befehl auf den Zeilenanfang oder hinter die eingefügte Zeile → beide Kandidaten prüfen
      const line = this.app.text.slice(0, r.focusOffset).split('\n').length - 1;
      const m = this.app.built.model;
      const at = (n: number) =>
        m.type === 'other' ? undefined : m.flat.find((e) => e.firstLine === n && e.id !== 'c:root');
      const el = at(line) ?? at(line - 1);
      if (el) {
        this.app.selection = [el.id];
        // SQ-03: Die Beschriftung einer neuen Nachricht wird sofort inline bearbeitet.
        if (el.kind === 'message') this.app.pendingEdit = el.id;
      }
    }
  }

  // ------------------------------------------------------------------ Zielberechnung

  private compute(g: Gesture, p: Pt): Drop {
    const app = this.app;
    const map = app.mapping;
    const built = app.built;
    if (!map) return { cmd: null, indicator: [] };
    const none: Drop = { cmd: null, indicator: [] };
    const size = this.stageSize();

    if (built.model.type === 'sequence') {
      const m = built.model as SequenceModel;
      const ls = [...map.lifelines].sort((a, b) => a.x - b.x);
      const span = ls.length ? { x1: ls[0].x - 20, x2: ls[ls.length - 1].x + 20 } : { x1: 0, x2: size.w };
      const nearest = nearestLifeline(map, p.x, 1e6);
      const S = (cmd: import('@puml/core-edit').SeqCommand): Command => ({ domain: 'sequence', cmd });

      if (g.kind === 'palette') {
        const a = g.item.action;
        if (a.kind === 'seq-participant') {
          const idx = participantIndexAt(map, p.x);
          const xs = ls.map((l) => l.x);
          const x =
            xs.length === 0
              ? 40
              : idx === 0
                ? xs[0] - 50
                : idx >= xs.length
                  ? xs[xs.length - 1] + 50
                  : (xs[idx - 1] + xs[idx]) / 2;
          return {
            cmd: S({ type: 'AddParticipant', keyword: a.keyword, index: idx }),
            indicator: [{ kind: 'vline', x, y1: 0, y2: size.h }],
          };
        }
        if (!ls.length) return none;
        const slot = sequenceSlotAt(built, map, p.x, p.y);
        if (a.kind === 'seq-message') {
          if (ls.length < 2 || !nearest) return none;
          const i = ls.findIndex((l) => l.name === nearest.name);
          const other = ls[i + 1] ?? ls[i - 1];
          const [from, to] = i + 1 < ls.length ? [ls[i], other] : [ls[i], other];
          return {
            cmd: S({ type: 'AddMessage', from: from.name, to: to.name, arrow: a.arrow, pos: slot.pos }),
            indicator: [{ kind: 'arrow', a: { x: from.x, y: slot.y }, b: { x: to.x, y: slot.y }, ok: true }],
          };
        }
        if (a.kind === 'seq-fragment')
          return {
            cmd: S({ type: 'AddFragment', keyword: a.keyword, cond: 'Bedingung', pos: slot.pos }),
            indicator: [{ kind: 'hline', y: slot.y, ...span }],
          };
        if (a.kind === 'seq-note')
          return {
            cmd: S({
              type: 'AddNote',
              pos: slot.pos,
              position: a.position,
              targets: nearest ? [nearest.name] : [],
              text: 'Notiz',
            }),
            indicator: [{ kind: 'hline', y: slot.y, ...span }],
          };
        if (a.kind === 'seq-divider')
          return {
            cmd: S({ type: 'AddDivider', pos: slot.pos, text: 'Abschnitt' }),
            indicator: [{ kind: 'hline', y: slot.y, ...span }],
          };
        if (a.kind === 'seq-ref')
          return {
            cmd: S({
              type: 'AddRef',
              pos: slot.pos,
              targets:
                ls.length > 1 && nearest
                  ? [nearest.name, (ls[ls.findIndex((l) => l.name === nearest.name) + 1] ?? ls[0]).name]
                  : [nearest!.name],
              text: 'Referenz',
            }),
            indicator: [{ kind: 'hline', y: slot.y, ...span }],
          };
        if (a.kind === 'seq-simple')
          return {
            cmd: S({ type: 'Paste', lines: [a.text], pos: slot.pos }),
            indicator: [{ kind: 'hline', y: slot.y, ...span }],
          };
        return none;
      }
      if (g.kind === 'move-items') {
        const slot = sequenceSlotAt(built, map, p.x, p.y, new Set(g.ids));
        return {
          cmd: S({ type: 'MoveItems', ids: g.ids, pos: slot.pos }),
          indicator: [{ kind: 'hline', y: slot.y, ...span }],
        };
      }
      if (g.kind === 'move-participant') {
        const idx = participantIndexAt(map, p.x, g.name);
        const others = ls.filter((l) => l.name !== g.name).map((l) => l.x);
        const x =
          others.length === 0
            ? p.x
            : idx === 0
              ? others[0] - 50
              : idx >= others.length
                ? others[others.length - 1] + 50
                : (others[idx - 1] + others[idx]) / 2;
        return {
          cmd: S({ type: 'MoveParticipant', name: g.name, toIndex: idx }),
          indicator: [{ kind: 'vline', x, y1: 0, y2: size.h }],
        };
      }
      if (g.kind === 'end-handle' && g.domain === 'sequence') {
        const l = nearestLifeline(map, p.x, 80);
        if (!l) return { cmd: null, indicator: [{ kind: 'arrow', a: this.start, b: p, ok: false }] };
        return {
          cmd: S({ type: 'SetMessageEnd', id: g.id, end: g.end, participant: l.name }),
          indicator: [{ kind: 'vline', x: l.x, y1: p.y - 14, y2: p.y + 14 }],
        };
      }
      if (g.kind === 'connect-seq') {
        const l = nearestLifeline(map, p.x, 80);
        const from = map.lifelines.find((x) => x.name === g.from);
        if (!l || !from) return none;
        const slot = sequenceSlotAt(built, map, this.start.x, this.start.y);
        return {
          cmd: S({ type: 'AddMessage', from: g.from, to: l.name, arrow: '->', pos: slot.pos }),
          indicator: [{ kind: 'arrow', a: { x: from.x, y: slot.y }, b: { x: l.x, y: slot.y }, ok: true }],
        };
      }
      void m;
      return none;
    }

    if (built.model.type === 'class') {
      const m = built.model as ClassModel;
      const K = (cmd: import('@puml/core-edit').ClassCommand): Command => ({ domain: 'class', cmd });
      const hit = hitTest(map, p);
      const hitClass = hit?.kind === 'classifier' ? (m.byId.get(hit.id) as ClsClassifier) : undefined;

      if (g.kind === 'palette') {
        const a = g.item.action;
        const cont = classContainerAt(built, map, p.x, p.y);
        const contRect =
          cont.id === 'c:root'
            ? { x: 0, y: 0, w: size.w, h: size.h }
            : (map.items.get(cont.id)?.rect ?? { x: 0, y: 0, w: size.w, h: size.h });
        const container = cont.id === 'c:root' ? undefined : cont.id;
        if (a.kind === 'cls-classifier')
          return {
            cmd: K({ type: 'AddClassifier', keyword: a.keyword, container }),
            indicator: [{ kind: 'rect', r: contRect, ok: true }],
          };
        if (a.kind === 'cls-container')
          return {
            cmd: K({ type: 'AddContainer', keyword: a.keyword, container }),
            indicator: [{ kind: 'rect', r: contRect, ok: true }],
          };
        if (a.kind === 'cls-note') {
          const r = hitClass ? map.items.get(hitClass.id)?.rect : null;
          return {
            cmd: K({ type: 'AddNote', target: hitClass ? refName(m, hitClass) : undefined, text: 'Notiz' }),
            indicator: r ? [{ kind: 'rect', r, ok: true }] : [],
          };
        }
        return none;
      }
      if (g.kind === 'move-class') {
        const self = m.byId.get(g.id) as ClsClassifier;
        // Nahbereich eines anderen Klassifizierers: relativ platzieren (CL-04); sonst in Container verschieben (CL-02)
        const targetCont = classContainerAt(built, map, p.x, p.y);
        for (const o of targetCont.id === self.parent.id ? m.classifiers : []) {
          if (o.id === g.id) continue;
          const r = map.items.get(o.id)?.rect;
          if (!r) continue;
          const pad = 30;
          const inside = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
          const near = p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
          if (near && !inside) {
            const dx = p.x < r.x ? r.x - p.x : p.x > r.x + r.w ? p.x - (r.x + r.w) : 0;
            const dy = p.y < r.y ? r.y - p.y : p.y > r.y + r.h ? p.y - (r.y + r.h) : 0;
            const side: 'above' | 'below' | 'left' | 'right' =
              dx > dy ? (p.x < r.x ? 'left' : 'right') : p.y < r.y ? 'above' : 'below';
            const line: Indicator =
              side === 'above'
                ? { kind: 'hline', y: r.y - 8, x1: r.x, x2: r.x + r.w }
                : side === 'below'
                  ? { kind: 'hline', y: r.y + r.h + 8, x1: r.x, x2: r.x + r.w }
                  : side === 'left'
                    ? { kind: 'vline', x: r.x - 8, y1: r.y, y2: r.y + r.h }
                    : { kind: 'vline', x: r.x + r.w + 8, y1: r.y, y2: r.y + r.h };
            return {
              cmd: K({ type: 'PlaceRelative', id: g.id, relativeTo: o.id, side }),
              indicator: [line],
              label: side,
            };
          }
        }
        const cont = classContainerAt(built, map, p.x, p.y);
        const rect =
          cont.id === 'c:root'
            ? { x: 0, y: 0, w: size.w, h: size.h }
            : (map.items.get(cont.id)?.rect ?? { x: 0, y: 0, w: size.w, h: size.h });
        if (cont.id === self.parent.id) return { cmd: null, indicator: [{ kind: 'rect', r: rect, ok: false }] };
        return {
          cmd: K({ type: 'MoveClassifier', id: g.id, container: cont.id }),
          indicator: [{ kind: 'rect', r: rect, ok: true }],
        };
      }
      if (g.kind === 'move-member') {
        if (!hitClass) return none;
        const r = map.items.get(hitClass.id)?.rect;
        const rows = map.members.filter((b) => b.classId === hitClass.id && b.rect);
        let index = rows.filter((b) => b.rect!.y + b.rect!.h / 2 < p.y).length;
        const rowsNow = rows.length;
        if (index > rowsNow) index = rowsNow;
        const y =
          rows.length === 0
            ? r
              ? r.y + r.h
              : p.y
            : index === 0
              ? rows[0].rect!.y
              : rows[index - 1].rect!.y + rows[index - 1].rect!.h;
        return {
          cmd: K({ type: 'MoveMember', classId: g.classId, line: g.line, toClassId: hitClass.id, index }),
          indicator: r ? [{ kind: 'hline', y, x1: r.x, x2: r.x + r.w }] : [],
        };
      }
      if (g.kind === 'end-handle' && g.domain === 'class') {
        if (!hitClass) return { cmd: null, indicator: [{ kind: 'arrow', a: this.start, b: p, ok: false }] };
        const r = map.items.get(hitClass.id)?.rect;
        return {
          cmd: K({ type: 'ReconnectRelation', id: g.id, end: g.end, target: refName(m, hitClass) }),
          indicator: r ? [{ kind: 'rect', r, ok: true }] : [],
        };
      }
      if (g.kind === 'connect-cls') {
        const src = m.byId.get(g.from) as ClsClassifier;
        const sr = map.items.get(g.from)?.rect;
        if (!src || !sr) return none;
        const a: Pt = { x: sr.x + sr.w / 2, y: sr.y + sr.h / 2 };
        if (!hitClass) return { cmd: null, indicator: [{ kind: 'arrow', a, b: p, ok: false }] };
        const tr = map.items.get(hitClass.id)?.rect;
        const arrow = this.tool?.arrow ?? '-->';
        return {
          cmd: K({ type: 'AddRelation', from: refName(m, src), to: refName(m, hitClass), arrow }),
          indicator: [
            { kind: 'arrow', a, b: p, ok: true },
            ...(tr ? [{ kind: 'rect' as const, r: tr, ok: true }] : []),
          ],
        };
      }
    }
    return none;
  }

  private stageSize() {
    const svg = this.stage?.querySelector('svg:not(.overlay)') as SVGSVGElement | null;
    const w = svg?.viewBox.baseVal?.width || svg?.clientWidth || 800;
    const h = svg?.viewBox.baseVal?.height || svg?.clientHeight || 600;
    return { w, h };
  }
}
