import type {
  BuiltModel,
  SeqBranch,
  SeqContainer,
  SeqFragment,
  SeqItem,
  SeqMessage,
  SequenceModel,
} from '@puml/core-model';
import type { Stmt } from '@puml/core-parser';
import {
  attachedStart,
  deleteLines,
  detectStyle,
  endLineOf,
  escapeLabel,
  fail,
  formatName,
  indentOf,
  insertLinesAt,
  noop,
  reindent,
  uniqueName,
  type EditResult,
  type Style,
  type TextEdit,
} from './util';

export type ContainerRef =
  { type: 'root' } | { type: 'branch'; fragId: string; branch: number } | { type: 'box'; id: string };
export interface InsertPos {
  container: ContainerRef;
  index: number;
}

export type SeqCommand =
  | { type: 'AddParticipant'; keyword?: string; name?: string; display?: string; index?: number }
  | { type: 'MoveParticipant'; name: string; toIndex: number }
  | { type: 'AddMessage'; from: string; to: string; label?: string; arrow?: string; pos: InsertPos }
  | { type: 'MoveItems'; ids: string[]; pos: InsertPos }
  | { type: 'SetMessageEnd'; id: string; end: 'from' | 'to'; participant: string }
  | { type: 'SetArrow'; id: string; arrow: string }
  | { type: 'SetLabel'; id: string; label: string }
  | { type: 'SetText'; id: string; text: string }
  | { type: 'SetFragment'; id: string; branch?: number; keyword?: string; cond?: string }
  | { type: 'WrapInFragment'; ids: string[]; keyword: string; cond?: string }
  | { type: 'UnwrapFragment'; id: string }
  | { type: 'AddBranch'; pos: InsertPos; keyword?: string; cond?: string }
  | { type: 'SetActivation'; id: string; mode: 'activate' | 'deactivate' | 'none' }
  | {
      type: 'AddNote';
      pos: InsertPos;
      position: 'over' | 'left' | 'right';
      targets: string[];
      text?: string;
    }
  | { type: 'AddFragment'; pos: InsertPos; keyword: string; cond?: string }
  | { type: 'AddDivider'; pos: InsertPos; text?: string }
  | { type: 'AddRef'; pos: InsertPos; targets: string[]; text?: string }
  | { type: 'Delete'; ids: string[] }
  | { type: 'RenameParticipant'; name: string; newName: string; mode: 'id' | 'display' }
  | {
      type: 'SetParticipantProps';
      name: string;
      keyword?: string;
      stereotype?: string;
      color?: string;
    }
  | { type: 'Paste'; lines: string[]; pos: InsertPos };

// ---------------------------------------------------------------- Helfer

const seq = (b: BuiltModel) => b.model as SequenceModel;

function containerOf(m: SequenceModel, ref: ContainerRef): SeqContainer | undefined {
  if (ref.type === 'root') return m.root;
  if (ref.type === 'box') return m.byId.get(ref.id) as SeqContainer | undefined;
  const f = m.byId.get(ref.fragId) as SeqFragment | undefined;
  return f?.branches[ref.branch];
}

function ownerStartLine(_m: SequenceModel, c: SeqContainer): number {
  if (c.kind === 'root') return -1;
  if (c.kind === 'branch') return c.line;
  return c.firstLine;
}

/** Zeile, vor der eine neue Anweisung an Position `index` des Containers eingefügt wird. */
function insertionLine(built: BuiltModel, c: SeqContainer, index: number): number {
  const items = c.items;
  const stmts = built.diagram.stmts;
  if (index < items.length) return attachedStart(built.doc, stmts, items[Math.max(0, index)].firstLine);
  if (items.length > 0) return items[items.length - 1].lastLine + 1;
  if (c.kind === 'root') return endLineOf(built);
  return ownerStartLine(seq(built), c) + 1;
}

function indentFor(built: BuiltModel, c: SeqContainer, index: number, style: Style): string {
  const { doc } = built;
  const m = seq(built);
  if (c.items.length > 0) {
    const ref = c.items[Math.min(index, c.items.length - 1)];
    return indentOf(doc.lines[ref.firstLine]);
  }
  if (c.kind === 'root') {
    const first = m.participants.find((p) => p.decl)?.decl;
    return first ? indentOf(doc.lines[first.firstLine]) : '';
  }
  return indentOf(doc.lines[ownerStartLine(m, c)]) + style.indentUnit;
}

const nameOf = (s: string) => formatName(s);

function arrowGap(style: Style) {
  return style.arrowSpaces ? ' ' : '';
}

function msgText(style: Style, from: string, to: string, arrow: string, label: string) {
  const g = arrowGap(style);
  const l = label.trim() === '' ? '' : ` : ${escapeLabel(label)}`;
  return `${nameOf(from)}${g}${arrow}${g}${nameOf(to)}${l}`;
}

function itemRange(built: BuiltModel, it: SeqItem): { first: number; last: number } {
  return { first: attachedStart(built.doc, built.diagram.stmts, it.firstLine), last: it.lastLine };
}

function getItem(m: SequenceModel, id: string): SeqItem | undefined {
  const e = m.byId.get(id);
  return e && e.kind !== 'participant' && e.kind !== 'classifier' && e.kind !== 'relation' && e.kind !== 'container'
    ? (e as SeqItem)
    : undefined;
}

function guard(built: BuiltModel): string | undefined {
  if (built.errors.length > 0 && built.errors.some((e) => e.message.includes('Block') || e.message.includes('end'))) {
    return 'Das Diagramm enthält Strukturfehler; Änderungen sind nur im Text möglich (SY-51).';
  }
  return undefined;
}

// ---------------------------------------------------------------- Teilnehmer

function declLine(style: Style, keyword: string, name: string, display?: string): string {
  if (display && display !== name) return `${keyword} ${nameOf(display)} as ${nameOf(name)}`;
  return `${keyword} ${nameOf(name)}`;
}

/** Zeile, vor der ein Teilnehmer deklariert werden muss, um an Index `t` zu erscheinen. */
function participantAnchor(
  built: BuiltModel,
  others: SequenceModel['participants'],
  t: number,
): { line: number; after: boolean } {
  if (t < others.length) {
    const p = others[t];
    const l = p.declared && p.decl ? p.decl.firstLine : p.firstUse;
    return { line: attachedStart(built.doc, built.diagram.stmts, l), after: false };
  }
  // ans Ende: hinter die späteste erste Verwendung
  let last = -1;
  for (const p of others) last = Math.max(last, p.declared && p.decl ? p.decl.lastLine : p.firstUse);
  if (last < 0) return { line: endLineOf(built), after: false };
  // Ende der Anweisung, die diese Zeile enthält
  const stmt = built.diagram.stmts.find((s) => s.firstLine <= last && s.lastLine >= last);
  return { line: (stmt?.lastLine ?? last) + 1, after: true };
}

function addParticipant(
  built: BuiltModel,
  c: Extract<SeqCommand, { type: 'AddParticipant' }>,
  style: Style,
): EditResult {
  const m = seq(built);
  const keyword = c.keyword ?? 'participant';
  const taken = new Set(m.participants.map((p) => p.name));
  const base = c.name ?? keyword.charAt(0).toUpperCase() + keyword.slice(1);
  const name = c.name && !taken.has(c.name) ? c.name : uniqueName(base, taken);
  const idx = c.index ?? m.participants.length;
  const a = participantAnchor(built, m.participants, idx);
  const indent = anchorIndent(built, a.line, m);
  const e = insertLinesAt(built.doc, a.line, [indent + declLine(style, keyword, name, c.display)], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function anchorIndent(built: BuiltModel, line: number, m: SequenceModel): string {
  const l = built.doc.lines[line];
  if (l && line < endLineOf(built)) return indentOf(l);
  const first = m.participants.find((p) => p.decl)?.decl;
  return first ? indentOf(built.doc.lines[first.firstLine]) : '';
}

function moveParticipant(
  built: BuiltModel,
  c: Extract<SeqCommand, { type: 'MoveParticipant' }>,
  style: Style,
): EditResult {
  const m = seq(built);
  const p = m.participants.find((x) => x.name === c.name);
  if (!p) return fail(`Teilnehmer „${c.name}“ nicht gefunden`);
  const cur = m.participants.indexOf(p);
  const target = Math.max(0, Math.min(c.toIndex, m.participants.length - 1));
  if (cur === target) return noop();
  const others = m.participants.filter((x) => x !== p);
  const a = participantAnchor(built, others, target);
  const indent = anchorIndent(built, a.line, m);
  const edits: TextEdit[] = [];
  let focus: number;
  if (p.declared && p.decl) {
    const r = { first: attachedStart(built.doc, built.diagram.stmts, p.decl.firstLine), last: p.decl.lastLine };
    // Zeilen unverändert verschieben (Einrückung der Zielzeile übernehmen)
    const text = [] as string[];
    for (let i = r.first; i <= r.last; i++)
      text.push(reindent(built.doc.lines[i].text, indentOf(built.doc.lines[r.first]), indent));
    if (a.line >= r.first && a.line <= r.last + 1) return noop();
    edits.push(deleteLines(built.doc, r));
    const ins = insertLinesAt(built.doc, a.line, text, style.eol);
    edits.push(ins);
    focus = ins.from;
  } else {
    const ins = insertLinesAt(built.doc, a.line, [indent + declLine(style, 'participant', p.name)], style.eol);
    edits.push(ins);
    focus = ins.from;
  }
  return { edits, focusOffset: focus };
}

// ---------------------------------------------------------------- Nachrichten & Einfügen

function addMessage(built: BuiltModel, c: Extract<SeqCommand, { type: 'AddMessage' }>, style: Style): EditResult {
  const m = seq(built);
  const cont = containerOf(m, c.pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, c.pos.index);
  const indent = indentFor(built, cont, c.pos.index, style);
  const e = insertLinesAt(
    built.doc,
    line,
    [indent + msgText(style, c.from, c.to, c.arrow ?? '->', c.label ?? '')],
    style.eol,
  );
  return { edits: [e], focusOffset: e.from };
}

function moveItems(built: BuiltModel, c: Extract<SeqCommand, { type: 'MoveItems' }>, style: Style): EditResult {
  const m = seq(built);
  const items = c.ids.map((id) => getItem(m, id)).filter((x): x is SeqItem => !!x);
  if (items.length === 0) return fail('Nichts zu verschieben');
  if (items.some((i) => i.readonly)) return fail('Element ist nur im Text bearbeitbar');
  items.sort((a, b) => a.firstLine - b.firstLine);
  const cont = containerOf(m, c.pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, c.pos.index);
  const indent = indentFor(built, cont, c.pos.index, style);
  const ranges = items.map((i) => itemRange(built, i));
  // Ziel innerhalb eines verschobenen Blocks?
  for (const r of ranges)
    if (line > r.first && line <= r.last) return fail('Ein Element kann nicht in sich selbst verschoben werden');
  // Unverändert, wenn die verschobenen Elemente zusammenhängend sind und das Ziel an ihrer Grenze liegt
  const contiguous = ranges.every((r, i) => i === 0 || r.first === ranges[i - 1].last + 1);
  if (contiguous && line >= ranges[0].first && line <= ranges[ranges.length - 1].last + 1) {
    const curIndent = indentOf(built.doc.lines[ranges[0].first]);
    if (curIndent === indent) return noop();
  }
  const text: string[] = [];
  for (const r of ranges) {
    const from = indentOf(built.doc.lines[r.first]);
    for (let i = r.first; i <= r.last; i++) text.push(reindent(built.doc.lines[i].text, from, indent));
  }
  const edits: TextEdit[] = ranges.map((r) => deleteLines(built.doc, r));
  const ins = insertLinesAt(built.doc, line, text, style.eol);
  edits.push(ins);
  return { edits, focusOffset: ins.from };
}

function getMsg(m: SequenceModel, id: string): SeqMessage | undefined {
  const e = m.byId.get(id);
  return e?.kind === 'message' ? e : undefined;
}

function setMessageEnd(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetMessageEnd' }>): EditResult {
  const msg = getMsg(seq(built), c.id);
  if (!msg) return fail('Nachricht nicht gefunden');
  const span = (c.end === 'from' ? msg.stmt.fromSpan : msg.stmt.toSpan) as { from: number; to: number } | undefined;
  if (!span) return fail('Nachrichtenende nicht bearbeitbar');
  return { edits: [{ ...span, insert: nameOf(c.participant) }] };
}

function setArrow(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetArrow' }>): EditResult {
  const msg = getMsg(seq(built), c.id);
  if (!msg) return fail('Nachricht nicht gefunden');
  const span = msg.stmt.arrowSpan as { from: number; to: number };
  if (msg.arrow === c.arrow) return noop();
  return { edits: [{ ...span, insert: c.arrow }] };
}

function setLabel(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetLabel' }>): EditResult {
  const msg = getMsg(seq(built), c.id);
  if (!msg) return fail('Nachricht nicht gefunden');
  const label = escapeLabel(c.label);
  const ls = msg.stmt.labelSpan as { from: number; to: number } | undefined;
  const line = built.doc.lines[msg.firstLine];
  if (ls) {
    if (label.trim() === '') {
      // „ : text“ komplett entfernen (inkl. Doppelpunkt)
      let from = ls.from - 1;
      while (from > line.from && /\s/.test(built.doc.text[from - 1])) from--;
      return { edits: [{ from, to: line.to, insert: '' }] };
    }
    // führendes Leerzeichen nach dem Doppelpunkt erhalten
    const raw = built.doc.text.slice(ls.from, line.to);
    const lead = /^\s*/.exec(raw)![0] || ' ';
    return { edits: [{ from: ls.from, to: line.to, insert: lead + label }] };
  }
  if (label.trim() === '') return noop();
  return { edits: [{ from: line.to, to: line.to, insert: ` : ${label}` }] };
}

// ---------------------------------------------------------------- Texte anderer Elemente

function setText(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetText' }>, style: Style): EditResult {
  const m = seq(built);
  const it = getItem(m, c.id);
  if (!it) return fail('Element nicht gefunden');
  if (it.kind === 'message') return setLabel(built, { type: 'SetLabel', id: c.id, label: c.text });
  if (it.kind === 'fragment') return setFragment(built, { type: 'SetFragment', id: c.id, cond: c.text }, style);
  if (!('stmt' in it)) return fail('Element hat keinen Text');
  const s = it.stmt;
  const line = built.doc.lines[s.firstLine];
  const text = escapeLabel(c.text);
  if (it.kind === 'note' || it.kind === 'ref') {
    if (!s.multiline) {
      const colon = line.text.indexOf(':');
      if (colon < 0) return { edits: [{ from: line.to, to: line.to, insert: ` : ${text}` }] };
      return { edits: [{ from: line.from + colon + 1, to: line.to, insert: ` ${text}` }] };
    }
    // mehrzeilig: Inhaltszeilen ersetzen
    const indent = indentOf(line) + style.indentUnit;
    const body = c.text.split(/\r?\n/).map((l) => indent + l);
    const first = s.firstLine + 1;
    const last = s.lastLine - 1;
    const from = built.doc.lines[first].from;
    const to = last >= first ? built.doc.lines[last].next : from;
    return { edits: [{ from, to, insert: body.map((l) => l + style.eol).join('') }] };
  }
  if (it.kind === 'divider') {
    return { edits: [{ from: line.from, to: line.to, insert: `${indentOf(line)}== ${text} ==` }] };
  }
  return fail('Text dieses Elements ist nur im Text bearbeitbar');
}

function setFragment(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetFragment' }>, _style: Style): EditResult {
  const f = seq(built).byId.get(c.id);
  if (f?.kind !== 'fragment') return fail('Fragment nicht gefunden');
  const br = f.branches[c.branch ?? 0];
  if (!br) return fail('Zweig nicht gefunden');
  const s = br.stmt;
  const line = built.doc.lines[s.firstLine];
  const edits: TextEdit[] = [];
  if (c.keyword && c.keyword !== br.keyword && s.kwSpan) {
    edits.push({ ...(s.kwSpan as { from: number; to: number }), insert: c.keyword });
  }
  if (c.cond !== undefined) {
    const cs = s.condSpan as { from: number; to: number } | undefined;
    const cond = escapeLabel(c.cond).trim();
    const start = cs ? cs.from : line.to;
    edits.push({ from: start, to: line.to, insert: cond ? ` ${cond}` : '' });
  }
  return { edits };
}

// ---------------------------------------------------------------- Fragmente

function wrap(built: BuiltModel, c: Extract<SeqCommand, { type: 'WrapInFragment' }>, style: Style): EditResult {
  const m = seq(built);
  const items = c.ids.map((id) => getItem(m, id)).filter((x): x is SeqItem => !!x);
  if (items.length === 0) return fail('Keine Elemente ausgewählt');
  items.sort((a, b) => a.firstLine - b.firstLine);
  const parent = items[0].parent;
  if (items.some((i) => i.parent !== parent))
    return fail('Zum Umschließen müssen alle Elemente im selben Block liegen');
  const first = itemRange(built, items[0]);
  const last = items[items.length - 1];
  const doc = built.doc;
  const indent = indentOf(doc.lines[first.first]);
  const head = `${indent}${c.keyword}${c.cond ? ' ' + escapeLabel(c.cond) : ''}`;
  const edits: TextEdit[] = [];
  const h = insertLinesAt(doc, first.first, [head], style.eol);
  edits.push(h);
  for (let i = first.first; i <= last.lastLine; i++) {
    if (doc.lines[i].text.trim() !== '')
      edits.push({ from: doc.lines[i].from, to: doc.lines[i].from, insert: style.indentUnit });
  }
  // Einfügungen an gleicher Stelle (Kopfzeile + Einrückung der ersten Zeile) → zusammenführen
  const merged = mergeSameOffset(edits);
  const tail = insertLinesAt(doc, last.lastLine + 1, [`${indent}end`], style.eol);
  merged.push(tail);
  return { edits: merged, focusOffset: h.from };
}

function mergeSameOffset(edits: TextEdit[]): TextEdit[] {
  const out: TextEdit[] = [];
  for (const e of [...edits]) {
    const prev = out.find((x) => x.from === e.from && x.to === e.to && e.from === e.to);
    if (prev) prev.insert += e.insert;
    else out.push({ ...e });
  }
  return out;
}

function unwrap(built: BuiltModel, c: Extract<SeqCommand, { type: 'UnwrapFragment' }>, style: Style): EditResult {
  const m = seq(built);
  const f = m.byId.get(c.id);
  if (f?.kind !== 'fragment') return fail('Fragment nicht gefunden');
  if (f.readonly || f.endLine < 0) return fail('Fragment ist nur im Text bearbeitbar');
  const doc = built.doc;
  const fragIndent = indentOf(doc.lines[f.firstLine]);
  const prefix = fragIndent + style.indentUnit;
  const edits: TextEdit[] = [];
  const header = new Set<number>([f.firstLine, f.endLine, ...f.branches.map((b) => b.line)]);
  for (const ln of header) edits.push(deleteLines(doc, { first: ln, last: ln }));
  for (let i = f.firstLine + 1; i < f.endLine; i++) {
    if (header.has(i)) continue;
    const t = doc.lines[i].text;
    if (t.startsWith(prefix))
      edits.push({ from: doc.lines[i].from, to: doc.lines[i].from + style.indentUnit.length, insert: '' });
  }
  return { edits };
}

function addBranch(built: BuiltModel, c: Extract<SeqCommand, { type: 'AddBranch' }>, style: Style): EditResult {
  const m = seq(built);
  const cont = containerOf(m, c.pos.container);
  if (!cont || cont.kind !== 'branch') return fail('Zweige können nur innerhalb eines Fragments eingefügt werden');
  const frag = (c.pos.container as { fragId: string }).fragId;
  const f = m.byId.get(frag) as SeqFragment;
  const kw = c.keyword ?? (f.keyword === 'par' || f.keyword === 'par2' ? 'and' : 'else');
  const line = insertionLine(built, cont, c.pos.index);
  const indent = indentOf(built.doc.lines[f.firstLine]);
  const e = insertLinesAt(built.doc, line, [`${indent}${kw}${c.cond ? ' ' + escapeLabel(c.cond) : ''}`], style.eol);
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Aktivierung, Notiz, Trenner

function setActivation(built: BuiltModel, c: Extract<SeqCommand, { type: 'SetActivation' }>, style: Style): EditResult {
  const m = seq(built);
  const msg = getMsg(m, c.id);
  if (!msg) return fail('Nachricht nicht gefunden');
  const s = msg.stmt;
  const doc = built.doc;
  const useShort = built.diagram.stmts.some((x) => x.kind === 'message' && x.activation);
  const actSpan = s.actSpan as { from: number; to: number } | undefined;
  const target = (s.to as string) || (s.from as string);
  if (c.mode === 'none') {
    if (actSpan) return { edits: [{ ...actSpan, insert: '' }] };
    const next = built.diagram.stmts.find((x) => x.firstLine === s.lastLine + 1);
    if (next?.kind === 'activation')
      return { edits: [deleteLines(doc, { first: next.firstLine, last: next.lastLine })] };
    return noop();
  }
  const kw = c.mode;
  if (useShort && !actSpan) {
    const at = (s.toSpan as { to: number } | undefined)?.to ?? doc.lines[s.firstLine].to;
    const short = kw === 'activate' ? ' ++' : ' --';
    return { edits: [{ from: at, to: at, insert: short }] };
  }
  if (actSpan) return { edits: [{ ...actSpan, insert: kw === 'activate' ? ' ++' : ' --' }] };
  const indent = indentOf(doc.lines[s.firstLine]);
  const e = insertLinesAt(doc, s.lastLine + 1, [`${indent}${kw} ${nameOf(target)}`], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function addNote(built: BuiltModel, c: Extract<SeqCommand, { type: 'AddNote' }>, style: Style): EditResult {
  const m = seq(built);
  const cont = containerOf(m, c.pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, c.pos.index);
  const indent = indentFor(built, cont, c.pos.index, style);
  const targets = c.targets.map(nameOf).join(', ');
  const pos = c.position === 'over' ? `over ${targets}` : `${c.position} of ${targets}`;
  const e = insertLinesAt(built.doc, line, [`${indent}note ${pos} : ${escapeLabel(c.text ?? 'Notiz')}`], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function addSimple(built: BuiltModel, pos: InsertPos, text: string, style: Style): EditResult {
  const m = seq(built);
  const cont = containerOf(m, pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, pos.index);
  const indent = indentFor(built, cont, pos.index, style);
  const e = insertLinesAt(built.doc, line, [indent + text], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function addFragment(built: BuiltModel, pos: InsertPos, keyword: string, cond: string, style: Style): EditResult {
  if (!/^(alt|opt|loop|par|break|critical|group)$/.test(keyword)) return fail('Unbekannter Fragmenttyp');
  const m = seq(built);
  const cont = containerOf(m, pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, pos.index);
  const indent = indentFor(built, cont, pos.index, style);
  const head = cond.trim() ? `${keyword} ${escapeLabel(cond.trim())}` : keyword;
  const e = insertLinesAt(built.doc, line, [indent + head, indent + 'end'], style.eol);
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Löschen

/** Zeilenbereiche, die zu den Elementen gehören; bei Teilnehmern auch alle abhängigen Zeilen. */
function collectDeletion(built: BuiltModel, ids: string[]): { first: number; last: number }[] {
  const m = seq(built);
  const doc = built.doc;
  const stmts = built.diagram.stmts;
  const ranges: { first: number; last: number }[] = [];
  const addStmtRange = (s: Stmt) => ranges.push({ first: attachedStart(doc, stmts, s.firstLine), last: s.lastLine });
  const gone = new Set<string>();
  for (const id of ids) {
    const e = m.byId.get(id);
    if (!e) continue;
    if (e.kind === 'participant') {
      gone.add(e.name);
      if (e.decl) addStmtRange(e.decl);
    } else if (e.kind === 'fragment') {
      ranges.push({ first: attachedStart(doc, stmts, e.firstLine), last: e.lastLine });
    } else if (e.kind === 'box') {
      ranges.push({ first: attachedStart(doc, stmts, e.firstLine), last: e.lastLine });
    } else if ('stmt' in e && e.stmt) {
      addStmtRange(e.stmt as Stmt);
    }
  }
  if (gone.size > 0) {
    const touches = (s: Stmt) => {
      if (s.kind === 'message') return gone.has(s.from as string) || gone.has(s.to as string);
      if (s.kind === 'activation') return gone.has(s.target as string);
      if (s.kind === 'note' || s.kind === 'ref')
        return ((s.targets as { name: string }[]) ?? []).some((t) => gone.has(t.name));
      return false;
    };
    for (const s of stmts) if (touches(s)) addStmtRange(s);
  }
  return ranges;
}

function mergeRanges(r: { first: number; last: number }[]): { first: number; last: number }[] {
  const s = [...r].sort((a, b) => a.first - b.first || b.last - a.last);
  const out: { first: number; last: number }[] = [];
  for (const x of s) {
    const p = out[out.length - 1];
    if (p && x.first <= p.last + 1 && x.first <= p.last) p.last = Math.max(p.last, x.last);
    else if (p && x.first === p.last + 1) p.last = Math.max(p.last, x.last);
    else out.push({ ...x });
  }
  return out;
}

function deleteElements(built: BuiltModel, c: Extract<SeqCommand, { type: 'Delete' }>): EditResult {
  const ranges = mergeRanges(collectDeletion(built, c.ids));
  if (ranges.length === 0) return noop();
  // Bereiche, die in einem anderen vollständig enthalten sind, sind bereits zusammengeführt
  let n = 0;
  for (const r of ranges) n += r.last - r.first + 1;
  // Einzeln löschen, jedoch zusammenhängende Bereiche wurden zusammengefasst
  return { edits: ranges.map((r) => deleteLines(built.doc, r)), affectedLines: n };
}

// ---------------------------------------------------------------- Umbenennen / Eigenschaften

function renameParticipant(
  built: BuiltModel,
  c: Extract<SeqCommand, { type: 'RenameParticipant' }>,
  style: Style,
): EditResult {
  const m = seq(built);
  const p = m.participants.find((x) => x.name === c.name);
  if (!p) return fail(`Teilnehmer „${c.name}“ nicht gefunden`);
  if (c.newName.trim() === '') return fail('Name darf nicht leer sein');
  if (c.mode === 'display') {
    if (p.decl) {
      const d = p.decl;
      if (d.hasAlias) {
        const sp = d.displaySpan as { from: number; to: number };
        const sameAsId = d.displaySpan === d.idSpan;
        if (!sameAsId) return { edits: [{ ...sp, insert: nameOf(c.newName) }] };
      }
      // ohne Alias: Anzeigename wird zu „"Neu" as Bezeichner"
      const sp = d.firstSpan as { from: number; to: number };
      return { edits: [{ ...sp, insert: `${nameOf(c.newName)} as ${nameOf(p.name)}` }] };
    }
    const at = attachedStart(built.doc, built.diagram.stmts, p.firstUse);
    const e = insertLinesAt(
      built.doc,
      at,
      [indentOf(built.doc.lines[at]) + `participant ${nameOf(c.newName)} as ${nameOf(p.name)}`],
      style.eol,
    );
    return { edits: [e] };
  }
  if (c.newName === p.name) return noop();
  if (m.participants.some((x) => x !== p && x.name === c.newName)) return fail(`„${c.newName}“ existiert bereits`);
  const edits: TextEdit[] = [];
  const rep = nameOf(c.newName);
  const push = (sp: { from: number; to: number } | undefined) => sp && edits.push({ ...sp, insert: rep });
  for (const s of built.diagram.stmts) {
    if (s.kind === 'participant' && s.id === p.name) {
      const sp = s.idSpan as { from: number; to: number };
      // ohne Alias gilt der Name auch als Anzeigename: dann bleibt der Anzeigetext identisch
      if (!s.hasAlias) edits.push({ ...sp, insert: rep });
      else edits.push({ ...sp, insert: rep });
    } else if (s.kind === 'message') {
      if (s.from === p.name) push(s.fromSpan as { from: number; to: number });
      if (s.to === p.name) push(s.toSpan as { from: number; to: number });
    } else if (s.kind === 'activation' && s.target === p.name) push(s.targetSpan as { from: number; to: number });
    else if (s.kind === 'note' || s.kind === 'ref') {
      for (const t of (s.targets as { name: string; span: { from: number; to: number } }[]) ?? [])
        if (t.name === p.name) push(t.span);
    }
  }
  return { edits };
}

function setParticipantProps(
  built: BuiltModel,
  c: Extract<SeqCommand, { type: 'SetParticipantProps' }>,
  style: Style,
): EditResult {
  const m = seq(built);
  const p = m.participants.find((x) => x.name === c.name);
  if (!p) return fail(`Teilnehmer „${c.name}“ nicht gefunden`);
  const doc = built.doc;
  if (!p.decl) {
    // SY-14: Deklaration automatisch einfügen
    const at = attachedStart(doc, built.diagram.stmts, p.firstUse);
    let line = `${indentOf(doc.lines[at])}${c.keyword ?? 'participant'} ${nameOf(p.name)}`;
    if (c.stereotype) line += ` <<${c.stereotype}>>`;
    if (c.color) line += ` ${c.color}`;
    const e = insertLinesAt(doc, at, [line], style.eol);
    return { edits: [e] };
  }
  const d = p.decl;
  const edits: TextEdit[] = [];
  if (c.keyword && c.keyword !== p.keyword)
    edits.push({ ...(d.keywordSpan as { from: number; to: number }), insert: c.keyword });
  const line = doc.lines[d.firstLine];
  let rest = line.text.slice(((d.restSpan as { from: number } | undefined)?.from ?? line.to) - line.from);
  const restStart = (d.restSpan as { from: number } | undefined)?.from ?? line.to;
  let changed = false;
  if (c.stereotype !== undefined) {
    changed = true;
    if (/<<.*?>>/.test(rest))
      rest = c.stereotype ? rest.replace(/<<.*?>>/, `<<${c.stereotype}>>`) : rest.replace(/\s*<<.*?>>/, '');
    else if (c.stereotype) rest = ` <<${c.stereotype}>>` + rest;
  }
  if (c.color !== undefined) {
    changed = true;
    if (/#[\w]+(\/#?\w+)?/.test(rest))
      rest = c.color ? rest.replace(/#[\w]+(\/#?\w+)?/, c.color) : rest.replace(/\s*#[\w]+(\/#?\w+)?/, '');
    else if (c.color) rest = rest.replace(/\s*$/, '') + ` ${c.color}` + (/\s+$/.test(rest) ? '' : '');
  }
  if (changed) edits.push({ from: restStart, to: line.to, insert: rest });
  return { edits };
}

// ---------------------------------------------------------------- Einfügen von Text

function paste(built: BuiltModel, c: Extract<SeqCommand, { type: 'Paste' }>, style: Style): EditResult {
  const m = seq(built);
  const cont = containerOf(m, c.pos.container);
  if (!cont) return fail('Zielcontainer nicht gefunden');
  const line = insertionLine(built, cont, c.pos.index);
  const indent = indentFor(built, cont, c.pos.index, style);
  const lines = [...c.lines];
  const base = lines.find((l) => l.trim() !== '');
  const from = base ? /^[ \t]*/.exec(base)![0] : '';
  const taken = new Set(m.participants.map((p) => p.name));
  // kollidierende Deklarationen umbenennen (SY-18)
  const snippet = lines.join('\n');
  const declRe =
    /^\s*(?:participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"[^"]+"\s+as\s+)?([^\s"]+)\s*$/gm;
  let dm: RegExpExecArray | null;
  const rename = new Map<string, string>();
  while ((dm = declRe.exec(snippet))) {
    if (taken.has(dm[1])) {
      const nn = uniqueName(dm[1].replace(/\d+$/, ''), new Set([...taken, ...rename.values()]));
      rename.set(dm[1], nn);
    }
  }
  let out = lines.map((l) => reindent(l, from, indent));
  for (const [a, b] of rename) {
    const re = new RegExp(`(?<![\\w"])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w"])`, 'g');
    out = out.map((l) => l.replace(re, b));
  }
  const e = insertLinesAt(built.doc, line, out, style.eol);
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Verteiler

export function applySequenceCommand(built: BuiltModel, c: SeqCommand): EditResult {
  if (c.type !== 'Delete' && c.type !== 'SetText') {
    const g = guard(built);
    if (g) return fail(g);
  }
  const style = detectStyle(built);
  switch (c.type) {
    case 'AddParticipant':
      return addParticipant(built, c, style);
    case 'MoveParticipant':
      return moveParticipant(built, c, style);
    case 'AddMessage':
      return addMessage(built, c, style);
    case 'MoveItems':
      return moveItems(built, c, style);
    case 'SetMessageEnd':
      return setMessageEnd(built, c);
    case 'SetArrow':
      return setArrow(built, c);
    case 'SetLabel':
      return setLabel(built, c);
    case 'SetText':
      return setText(built, c, style);
    case 'SetFragment':
      return setFragment(built, c, style);
    case 'WrapInFragment':
      return wrap(built, c, style);
    case 'UnwrapFragment':
      return unwrap(built, c, style);
    case 'AddBranch':
      return addBranch(built, c, style);
    case 'SetActivation':
      return setActivation(built, c, style);
    case 'AddNote':
      return addNote(built, c, style);
    case 'AddFragment':
      return addFragment(built, c.pos, c.keyword, c.cond ?? '', style);
    case 'AddDivider':
      return addSimple(built, c.pos, `== ${escapeLabel(c.text ?? 'Abschnitt')} ==`, style);
    case 'AddRef':
      return addSimple(
        built,
        c.pos,
        `ref over ${c.targets.map(nameOf).join(', ')} : ${escapeLabel(c.text ?? 'Referenz')}`,
        style,
      );
    case 'Delete':
      return deleteElements(built, c);
    case 'RenameParticipant':
      return renameParticipant(built, c, style);
    case 'SetParticipantProps':
      return setParticipantProps(built, c, style);
    case 'Paste':
      return paste(built, c, style);
  }
}

export type { SeqBranch };
