import type { BuiltModel, ClassModel, ClsClassifier, ClsContainer, ClsRelation } from '@puml/core-model';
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

export type RelationParts = { left?: string; line?: string; right?: string };

export type ClassCommand =
  | { type: 'AddClassifier'; keyword?: string; name?: string; container?: string }
  | { type: 'AddContainer'; keyword?: string; name?: string; container?: string }
  | { type: 'MoveClassifier'; id: string; container: string }
  | { type: 'AddMember'; classId: string; text: string; index?: number }
  | { type: 'EditMember'; classId: string; line: number; text: string }
  | { type: 'MoveMember'; classId: string; line: number; toClassId: string; index?: number }
  | { type: 'DeleteMember'; classId: string; line: number }
  | { type: 'AddRelation'; from: string; to: string; arrow?: string; label?: string }
  | ({
      type: 'SetRelation';
      id: string;
      direction?: 'up' | 'down' | 'left' | 'right' | '';
      hidden?: boolean;
      label?: string;
      mult1?: string;
      mult2?: string;
    } & RelationParts)
  | { type: 'ReconnectRelation'; id: string; end: 'from' | 'to'; target: string }
  | { type: 'ChangeKeyword'; id: string; keyword: string }
  | { type: 'SetMembersHidden'; id: string; hidden: boolean }
  | { type: 'Rename'; id: string; newName: string; mode: 'id' | 'display' }
  | { type: 'SetClassifierProps'; id: string; stereotype?: string; color?: string }
  | { type: 'AddNote'; target?: string; text?: string; position?: 'left' | 'right' | 'top' | 'bottom' }
  | { type: 'SetText'; id: string; text: string }
  | { type: 'PlaceRelative'; id: string; relativeTo: string; side: 'above' | 'below' | 'left' | 'right' }
  | { type: 'Delete'; ids: string[] }
  | { type: 'Paste'; lines: string[]; container?: string };

const cls = (b: BuiltModel) => b.model as ClassModel;

function getContainer(m: ClassModel, id: string | undefined): ClsContainer | undefined {
  if (!id || id === 'root' || id === 'c:root') return m.root;
  const e = m.byId.get(id);
  return e?.kind === 'container' ? e : undefined;
}
function getClass(m: ClassModel, id: string): ClsClassifier | undefined {
  const e = m.byId.get(id);
  return e?.kind === 'classifier' ? e : undefined;
}

/** Zeile der schließenden Klammer bzw. von @enduml. */
function containerEnd(built: BuiltModel, c: ClsContainer): number {
  return c.kind === 'container' && c.parent ? c.endLine : endLineOf(built);
}

function bodyIndent(built: BuiltModel, c: ClsContainer, style: Style): string {
  const doc = built.doc;
  const first = c.children.find((x) => !('readonly' in x && x.readonly && false));
  if (first) return indentOf(doc.lines[first.firstLine]);
  if (!c.parent) return '';
  return indentOf(doc.lines[c.firstLine]) + style.indentUnit;
}

/** Einfügezeile für Deklarationen im Container (SY-12). */
function declInsertLine(built: BuiltModel, c: ClsContainer): number {
  const kids = c.children;
  const lastDecl = [...kids].reverse().find((k) => k.kind === 'classifier' || k.kind === 'container');
  if (lastDecl) return lastDecl.lastLine + 1;
  const firstRel = kids.find((k) => k.kind === 'relation');
  if (firstRel) return attachedStart(built.doc, built.diagram.stmts, firstRel.firstLine);
  return containerEnd(built, c);
}

function relInsertLine(built: BuiltModel, c: ClsContainer): number {
  const lastRel = [...c.children].reverse().find((k) => k.kind === 'relation');
  if (lastRel) return lastRel.lastLine + 1;
  return containerEnd(built, c);
}

/** Kürzester Name, mit dem `target` von `from` aus wie in PlantUML aufgelöst wird. */
function refName(target: ClsClassifier, from: ClsContainer): string {
  if (from.qualified && target.qualified.startsWith(from.qualified + '.'))
    return target.qualified.slice(from.qualified.length + 1);
  if (!target.parent.qualified) return target.name;
  return target.qualified;
}

function classText(style: Style, keyword: string, name: string): string {
  void style;
  return `${keyword} ${formatName(name)}`;
}

function allNames(m: ClassModel): Set<string> {
  const s = new Set<string>();
  for (const c of m.classifiers) s.add(c.name);
  return s;
}

const BASE_NAMES: Record<string, string> = {
  class: 'Klasse',
  'abstract class': 'Klasse',
  abstract: 'Klasse',
  interface: 'Interface',
  enum: 'Enum',
  annotation: 'Annotation',
  entity: 'Entity',
  struct: 'Struct',
  record: 'Record',
  exception: 'Exception',
  protocol: 'Protocol',
  object: 'Objekt',
};

// ---------------------------------------------------------------- Anlegen

function addClassifier(
  built: BuiltModel,
  c: Extract<ClassCommand, { type: 'AddClassifier' }>,
  style: Style,
): EditResult {
  const m = cls(built);
  const cont = getContainer(m, c.container);
  if (!cont) return fail('Container nicht gefunden');
  const keyword = c.keyword ?? 'class';
  const taken = allNames(m);
  const name = c.name && !taken.has(c.name) ? c.name : uniqueName(c.name ?? BASE_NAMES[keyword] ?? 'Klasse', taken);
  const line = declInsertLine(built, cont);
  const e = insertLinesAt(
    built.doc,
    line,
    [bodyIndent(built, cont, style) + classText(style, keyword, name)],
    style.eol,
  );
  return { edits: [e], focusOffset: e.from };
}

function addContainer(built: BuiltModel, c: Extract<ClassCommand, { type: 'AddContainer' }>, style: Style): EditResult {
  const m = cls(built);
  const cont = getContainer(m, c.container);
  if (!cont) return fail('Container nicht gefunden');
  const keyword = c.keyword ?? 'package';
  const names = new Set(m.flat.filter((e) => e.kind === 'container').map((e) => (e as ClsContainer).name));
  const name = c.name && !names.has(c.name) ? c.name : uniqueName(c.name ?? 'Paket', names);
  const line = declInsertLine(built, cont);
  const indent = bodyIndent(built, cont, style);
  const e = insertLinesAt(built.doc, line, [`${indent}${keyword} ${formatName(name)} {`, `${indent}}`], style.eol);
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Verschieben

function moveClassifier(
  built: BuiltModel,
  c: Extract<ClassCommand, { type: 'MoveClassifier' }>,
  style: Style,
): EditResult {
  const m = cls(built);
  const k = getClass(m, c.id);
  if (!k || !k.stmt) return fail('Klasse nicht gefunden oder nur implizit deklariert');
  if (k.readonly) return fail('Klasse ist nur im Text bearbeitbar');
  const target = getContainer(m, c.container);
  if (!target) return fail('Zielcontainer nicht gefunden');
  if (target === k.parent) return noop();
  if (target.children.some((x) => x.kind === 'classifier' && x.name === k.name)) {
    return fail(`Im Zielcontainer existiert bereits „${k.name}“`);
  }
  // Ein Container kann nicht in sich selbst verschoben werden (Klassen sind Blätter, daher nur Ziel-Vorfahren prüfen)
  const doc = built.doc;
  const range = { first: attachedStart(doc, built.diagram.stmts, k.firstLine), last: k.lastLine };
  const indent = bodyIndent(built, target, style);
  const ins = declInsertLine(built, target);
  // Ziel darf nicht innerhalb des verschobenen Blocks liegen
  if (ins > range.first && ins <= range.last) return fail('Ungültiges Ziel');
  const from = indentOf(doc.lines[range.first]);
  const text: string[] = [];
  for (let i = range.first; i <= range.last; i++) text.push(reindent(doc.lines[i].text, from, indent));
  const edits: TextEdit[] = [deleteLines(doc, range)];
  const insEdit = insertLinesAt(doc, ins, text, style.eol);
  edits.push(insEdit);

  // Namensauflösung (SY-17): Beziehungen vor der neuen Deklaration müssen qualifiziert werden,
  // Beziehungen mit der alten qualifizierten Schreibweise müssen angepasst werden.
  const newQualified = target.qualified ? `${target.qualified}.${k.name}` : k.name;
  const newDeclLine = ins; // alte Koordinaten
  for (const r of m.relations) {
    for (const end of ['from', 'to'] as const) {
      const rc = end === 'from' ? r.fromClass : r.toClass;
      if (rc !== k) continue;
      const span = (end === 'from' ? r.stmt.fromSpan : r.stmt.toSpan) as { from: number; to: number };
      const written = end === 'from' ? r.from : r.to;
      const relAfterDecl = r.firstLine >= newDeclLine && !(r.firstLine >= range.first && r.firstLine <= range.last);
      const wanted = relAfterDecl ? refNameFromQualified(newQualified, r.parent) : newQualified;
      if (written !== wanted && needsRewrite(written, k, newQualified, relAfterDecl)) {
        edits.push({ ...span, insert: formatName(wanted) });
      }
    }
  }
  for (const n of m.flat) {
    if (n.kind !== 'cnote' || n.targetClass !== k) continue;
    const t = (n.stmt.targets as { name: string; span: { from: number; to: number } }[] | undefined)?.[0];
    if (t && n.firstLine < newDeclLine && t.name !== newQualified)
      edits.push({ ...t.span, insert: formatName(newQualified) });
  }
  return { edits, focusOffset: insEdit.from };
}

function refNameFromQualified(q: string, from: ClsContainer): string {
  if (from.qualified && q.startsWith(from.qualified + '.')) return q.slice(from.qualified.length + 1);
  return q.includes('.') ? q.slice(q.lastIndexOf('.') + 1) : q;
}

function needsRewrite(written: string, k: ClsClassifier, newQualified: string, afterDecl: boolean): boolean {
  if (afterDecl) return written === k.qualified && k.qualified !== k.name && written !== newQualified.split('.').pop();
  return written !== newQualified;
}

// ---------------------------------------------------------------- Mitglieder

function memberIndent(built: BuiltModel, k: ClsClassifier, style: Style): string {
  const doc = built.doc;
  const firstMember = k.members.find((x) => x.text.trim() !== '');
  if (firstMember) return indentOf(doc.lines[firstMember.line]);
  return indentOf(doc.lines[k.firstLine]) + style.indentUnit;
}

function addMemberLines(
  built: BuiltModel,
  k: ClsClassifier,
  texts: string[],
  style: Style,
  index?: number,
): EditResult {
  const doc = built.doc;
  const stmt = k.stmt;
  if (!stmt) {
    // implizit: Deklaration mit Rumpf erzeugen
    const at = attachedStart(doc, built.diagram.stmts, k.firstLine);
    const ind = indentOf(doc.lines[at]);
    const lines = [`${ind}class ${formatName(k.name)} {`, ...texts.map((t) => ind + style.indentUnit + t), `${ind}}`];
    const e = insertLinesAt(doc, at, lines, style.eol);
    return { edits: [e], focusOffset: e.from };
  }
  const indent = memberIndent(built, k, style);
  if (!k.hasBody) {
    const declLine = doc.lines[stmt.firstLine];
    const ind = indentOf(declLine);
    const edits: TextEdit[] = [{ from: declLine.to, to: declLine.to, insert: ' {' }];
    const e = insertLinesAt(
      doc,
      stmt.lastLine + 1,
      [...texts.map((t) => ind + style.indentUnit + t), `${ind}}`],
      style.eol,
    );
    edits.push(e);
    return { edits, focusOffset: e.from };
  }
  const closeLine = stmt.bodyCloseLine as number;
  const openLine = stmt.bodyOpenLine as number;
  if (openLine === closeLine) {
    // `class A { }` einzeilig → mehrzeilig aufspalten
    const l = doc.lines[openLine];
    const ind = indentOf(l);
    const open = (stmt.openSpan as { from: number } | undefined)?.from ?? l.to;
    const head = l.text.slice(0, open - l.from).trimEnd();
    const e: TextEdit = {
      from: l.from,
      to: l.to,
      insert: [head + ' {', ...texts.map((t) => ind + style.indentUnit + t), `${ind}}`].join(style.eol),
    };
    return { edits: [e], focusOffset: l.from };
  }
  const real = k.members;
  const pos = index === undefined || index >= real.length ? closeLine : real[index].line;
  const e = insertLinesAt(
    doc,
    pos,
    texts.map((t) => indent + t),
    style.eol,
  );
  return { edits: [e], focusOffset: e.from };
}

function addMember(built: BuiltModel, c: Extract<ClassCommand, { type: 'AddMember' }>, style: Style): EditResult {
  const k = getClass(cls(built), c.classId);
  if (!k) return fail('Klasse nicht gefunden');
  if (k.readonly) return fail('Klasse ist nur im Text bearbeitbar');
  return addMemberLines(built, k, [c.text], style, c.index);
}

function editMember(built: BuiltModel, c: Extract<ClassCommand, { type: 'EditMember' }>): EditResult {
  const k = getClass(cls(built), c.classId);
  const mem = k?.members.find((x) => x.line === c.line);
  if (!k || !mem) return fail('Mitglied nicht gefunden');
  const l = built.doc.lines[c.line];
  const text = escapeLabel(c.text);
  if (
    k.stmt?.kind === 'classifier' &&
    k.members.indexOf(mem) >= 0 &&
    c.line >= (k.stmt.firstLine as number) &&
    c.line <= (k.stmt.lastLine as number)
  ) {
    return { edits: [{ from: l.from, to: l.to, insert: indentOf(l) + text }] };
  }
  // Kurzform `A : text`
  const ts = built.diagram.stmts.find((s) => s.kind === 'member-line' && s.firstLine === c.line)?.textSpan as
    { from: number } | undefined;
  if (ts) return { edits: [{ from: ts.from, to: l.to, insert: ' ' + text }] };
  return fail('Mitglied nicht bearbeitbar');
}

function deleteMember(built: BuiltModel, c: Extract<ClassCommand, { type: 'DeleteMember' }>): EditResult {
  const k = getClass(cls(built), c.classId);
  if (!k?.members.find((x) => x.line === c.line)) return fail('Mitglied nicht gefunden');
  return { edits: [deleteLines(built.doc, { first: c.line, last: c.line })], affectedLines: 1 };
}

function moveMember(built: BuiltModel, c: Extract<ClassCommand, { type: 'MoveMember' }>, style: Style): EditResult {
  const m = cls(built);
  const src = getClass(m, c.classId);
  const dst = getClass(m, c.toClassId);
  const mem = src?.members.find((x) => x.line === c.line);
  if (!src || !dst || !mem) return fail('Mitglied oder Klasse nicht gefunden');
  if (src === dst) {
    const idx = src.members.indexOf(mem);
    const target = c.index ?? src.members.length;
    if (target === idx || target === idx + 1) return noop();
  }
  const text = mem.text.trim();
  const doc = built.doc;
  const del = deleteLines(doc, { first: c.line, last: c.line });
  const add = addMemberLines(built, dst, [text], style, c.index);
  if (add.error) return add;
  // Löschen und Einfügen dürfen sich nicht überlappen
  return { edits: [del, ...add.edits], focusOffset: add.focusOffset };
}

// ---------------------------------------------------------------- Beziehungen

function composeArrow(left: string | undefined, line: string, right: string | undefined): string {
  return `${left ?? ''}${line}${right ?? ''}`;
}

function addRelation(built: BuiltModel, c: Extract<ClassCommand, { type: 'AddRelation' }>, style: Style): EditResult {
  const m = cls(built);
  const a = m.classifiers.find((k) => k.name === c.from || k.qualified === c.from);
  const b = m.classifiers.find((k) => k.name === c.to || k.qualified === c.to);
  if (!a || !b) return fail('Klasse nicht gefunden');
  const cont = a.parent === b.parent ? a.parent : m.root;
  const line = relInsertLine(built, cont);
  const g = style.arrowSpaces ? ' ' : '';
  const lab = c.label ? ` : ${escapeLabel(c.label)}` : '';
  const e = insertLinesAt(
    built.doc,
    line,
    [
      `${bodyIndent(built, cont, style)}${formatName(refName(a, cont))}${g}${c.arrow ?? '-->'}${g}${formatName(refName(b, cont))}${lab}`,
    ],
    style.eol,
  );
  return { edits: [e], focusOffset: e.from };
}

function setRelation(built: BuiltModel, c: Extract<ClassCommand, { type: 'SetRelation' }>, style: Style): EditResult {
  const m = cls(built);
  const r = m.byId.get(c.id);
  if (r?.kind !== 'relation') return fail('Beziehung nicht gefunden');
  const s = r.stmt;
  const doc = built.doc;
  const edits: TextEdit[] = [];
  const left = c.left !== undefined ? c.left : (s.left as string | undefined);
  const right = c.right !== undefined ? c.right : (s.right as string | undefined);
  let line = c.line !== undefined ? c.line : (s.lineText as string);
  if (c.hidden !== undefined || c.direction !== undefined) {
    const ch = line[0] === '.' ? '.' : '-';
    const cur = /^([-.=]+)(?:(up|down|left|right|u|d|l|r|\[[^\]]*\]))?([-.=]*)$/.exec(line);
    let dir = cur?.[2] ?? '';
    if (c.direction !== undefined) dir = c.direction;
    if (c.hidden) dir = `[hidden]${dir && !dir.startsWith('[') ? dir : ''}`;
    else if (c.hidden === false && dir.startsWith('[hidden]')) dir = dir.slice(8);
    line = dir ? `${ch}${dir}${ch}` : ch.repeat(Math.max(2, cur?.[1].length ?? 2));
    if (c.line !== undefined && c.direction === undefined && c.hidden === undefined) line = c.line;
  }
  const arrow = composeArrow(left, line, right);
  const m1 = c.mult1 !== undefined ? c.mult1 : (s.mult1 as string | undefined);
  const m2 = c.mult2 !== undefined ? c.mult2 : (s.mult2 as string | undefined);
  const q = (x: string | undefined) => (x === undefined || x === '' ? '' : x.startsWith('"') ? x : `"${x}"`);
  const sp = style.arrowSpaces ? ' ' : '';
  const fromSpan = s.fromSpan as { to: number };
  const toSpan = s.toSpan as { from: number };
  const oldRegion = doc.text.slice(fromSpan.to, toSpan.from);
  const newRegion = `${q(m1) ? ' ' + q(m1) : ''}${sp || (q(m1) ? ' ' : '')}${arrow}${sp || (q(m2) ? ' ' : '')}${q(m2) ? q(m2) + ' ' : ''}`;
  if (oldRegion !== newRegion) {
    // Nur ändern, wenn sich der fachliche Inhalt ändert (Leerraum sonst unangetastet lassen)
    const same =
      (s.arrow as string) === arrow &&
      q(s.mult1 as string | undefined) === q(m1) &&
      q(s.mult2 as string | undefined) === q(m2);
    if (!same) edits.push({ from: fromSpan.to, to: toSpan.from, insert: newRegion });
  }
  if (c.label !== undefined) {
    const ls = s.labelSpan as { from: number } | undefined;
    const l = doc.lines[r.firstLine];
    const lab = escapeLabel(c.label);
    if (ls) {
      if (lab === '') {
        let from = ls.from - 1;
        while (from > l.from && /\s/.test(doc.text[from - 1])) from--;
        edits.push({ from, to: l.to, insert: '' });
      } else {
        const lead = /^\s*/.exec(doc.text.slice(ls.from, l.to))![0] || ' ';
        edits.push({ from: ls.from, to: l.to, insert: lead + lab });
      }
    } else if (lab !== '') edits.push({ from: l.to, to: l.to, insert: ` : ${lab}` });
  }
  return { edits };
}

function reconnect(built: BuiltModel, c: Extract<ClassCommand, { type: 'ReconnectRelation' }>): EditResult {
  const m = cls(built);
  const r = m.byId.get(c.id);
  if (r?.kind !== 'relation') return fail('Beziehung nicht gefunden');
  const t = m.classifiers.find((k) => k.name === c.target || k.qualified === c.target);
  if (!t) return fail('Zielklasse nicht gefunden');
  const span = (c.end === 'from' ? r.stmt.fromSpan : r.stmt.toSpan) as { from: number; to: number };
  const cur = c.end === 'from' ? r.fromClass : r.toClass;
  if (cur === t) return noop();
  return { edits: [{ ...span, insert: formatName(refName(t, r.parent)) }] };
}

function placeRelative(
  built: BuiltModel,
  c: Extract<ClassCommand, { type: 'PlaceRelative' }>,
  style: Style,
): EditResult {
  const m = cls(built);
  const a = getClass(m, c.id);
  const b = getClass(m, c.relativeTo);
  if (!a || !b) return fail('Klasse nicht gefunden');
  // a wird relativ zu b platziert: side = Lage von a bezogen auf b
  const dirFromBtoA = { above: 'up', below: 'down', left: 'left', right: 'right' }[c.side] as
    'up' | 'down' | 'left' | 'right';
  const opp = { up: 'down', down: 'up', left: 'right', right: 'left' } as const;
  const rel = m.relations.find((r) => (r.fromClass === a && r.toClass === b) || (r.fromClass === b && r.toClass === a));
  if (rel) {
    // Richtungshinweis zeigt vom From- zum To-Ende
    const dir = rel.fromClass === b ? dirFromBtoA : opp[dirFromBtoA];
    return setRelation(built, { type: 'SetRelation', id: rel.id, direction: dir }, style);
  }
  const cont = a.parent === b.parent ? a.parent : m.root;
  const line = relInsertLine(built, cont);
  const g = style.arrowSpaces ? ' ' : '';
  const e = insertLinesAt(
    built.doc,
    line,
    [
      `${bodyIndent(built, cont, style)}${formatName(refName(b, cont))}${g}-[hidden]${dirFromBtoA}-${g}${formatName(refName(a, cont))}`,
    ],
    style.eol,
  );
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Typ, Namen, Eigenschaften

function changeKeyword(built: BuiltModel, c: Extract<ClassCommand, { type: 'ChangeKeyword' }>): EditResult {
  const m = cls(built);
  const k = m.byId.get(c.id);
  if (k?.kind === 'classifier' && k.stmt) {
    if (k.keyword === c.keyword) return noop();
    return { edits: [{ ...(k.stmt.keywordSpan as { from: number; to: number }), insert: c.keyword }] };
  }
  if (k?.kind === 'container' && k.stmt) {
    return { edits: [{ ...(k.stmt.keywordSpan as { from: number; to: number }), insert: c.keyword }] };
  }
  return fail('Element nicht gefunden');
}

/** CL-10: Mitglieder pro Klasse aus-/einblenden (`hide Klasse members`). */
function setMembersHidden(
  built: BuiltModel,
  c: Extract<ClassCommand, { type: 'SetMembersHidden' }>,
  style: Style,
): EditResult {
  const m = cls(built);
  const k = getClass(m, c.id);
  if (!k) return fail('Klasse nicht gefunden');
  const doc = built.doc;
  const names = new Set([k.name, k.qualified].map((n) => n.toLowerCase()));
  const rx = /^\s*hide\s+("[^"]+"|\S+)\s+members\s*$/i;
  const hit = doc.lines.findIndex((l) => {
    const mm = rx.exec(l.text);
    return !!mm && names.has(mm[1].replace(/^"|"$/g, '').toLowerCase());
  });
  if (!c.hidden) {
    return hit < 0 ? noop() : { edits: [deleteLines(doc, { first: hit, last: hit })] };
  }
  if (hit >= 0) return noop();
  const line = relInsertLine(built, m.root);
  const e = insertLinesAt(doc, line, [`hide ${formatName(refName(k, m.root))} members`], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function rename(built: BuiltModel, c: Extract<ClassCommand, { type: 'Rename' }>, style: Style): EditResult {
  const m = cls(built);
  const k = getClass(m, c.id);
  if (!k) {
    const cont = m.byId.get(c.id);
    if (cont?.kind === 'container' && cont.stmt?.nameSpan) {
      return { edits: [{ ...(cont.stmt.nameSpan as { from: number; to: number }), insert: formatName(c.newName) }] };
    }
    return fail('Element nicht gefunden');
  }
  if (c.newName.trim() === '') return fail('Name darf nicht leer sein');
  const doc = built.doc;
  if (c.mode === 'display') {
    if (!k.stmt) return fail('Implizite Klasse: zuerst deklarieren');
    const s = k.stmt;
    if (k.stmt.hasAlias) {
      const first = s.firstSpan as { from: number; to: number };
      const second = s.secondSpan as { from: number; to: number };
      const idIsSecond = (s.idSpan as { from: number }).from === second.from;
      const sp = idIsSecond ? first : second;
      return { edits: [{ ...sp, insert: formatName(c.newName) }] };
    }
    const sp = s.firstSpan as { from: number; to: number };
    return { edits: [{ ...sp, insert: `${formatName(c.newName)} as ${formatName(k.name)}` }] };
  }
  if (c.newName === k.name) return noop();
  if (m.classifiers.some((x) => x !== k && x.name === c.newName)) return fail(`„${c.newName}“ existiert bereits`);
  void style;
  const edits: TextEdit[] = [];
  if (k.stmt) edits.push({ ...(k.stmt.idSpan as { from: number; to: number }), insert: formatName(c.newName) });
  const writtenAs = (w: string) => w === k.name || w === k.qualified;
  const newRef = (w: string) =>
    w === k.qualified && k.qualified !== k.name ? k.qualified.slice(0, -k.name.length) + c.newName : c.newName;
  for (const r of m.relations) {
    if (r.fromClass === k && writtenAs(r.from))
      edits.push({ ...(r.stmt.fromSpan as { from: number; to: number }), insert: formatName(newRef(r.from)) });
    if (r.toClass === k && writtenAs(r.to))
      edits.push({ ...(r.stmt.toSpan as { from: number; to: number }), insert: formatName(newRef(r.to)) });
  }
  for (const e of m.flat) {
    if (e.kind === 'cnote' && e.targetClass === k) {
      const t = (e.stmt.targets as { name: string; span: { from: number; to: number } }[])?.[0];
      if (t && writtenAs(t.name)) edits.push({ ...t.span, insert: formatName(newRef(t.name)) });
    }
  }
  for (const s of built.diagram.stmts) {
    if (s.kind === 'member-line' && (s.owner === k.name || s.owner === k.qualified)) {
      edits.push({ ...(s.ownerSpan as { from: number; to: number }), insert: formatName(c.newName) });
    }
  }
  void doc;
  return { edits };
}

function setClassifierProps(
  built: BuiltModel,
  c: Extract<ClassCommand, { type: 'SetClassifierProps' }>,
  style: Style,
): EditResult {
  const k = getClass(cls(built), c.id);
  if (!k) return fail('Klasse nicht gefunden');
  const doc = built.doc;
  if (!k.stmt) {
    const at = attachedStart(doc, built.diagram.stmts, k.firstLine);
    let line = `${indentOf(doc.lines[at])}class ${formatName(k.name)}`;
    if (c.stereotype) line += ` <<${c.stereotype}>>`;
    if (c.color) line += ` ${c.color}`;
    return { edits: [insertLinesAt(doc, at, [line], style.eol)] };
  }
  const s = k.stmt;
  const l = doc.lines[s.firstLine];
  const open = (s.openSpan as { from: number } | undefined)?.from ?? l.to;
  let head = doc.text.slice(l.from, open);
  const tail = doc.text.slice(open, l.to);
  if (c.stereotype !== undefined) {
    if (/<<.*?>>/.test(head))
      head = c.stereotype ? head.replace(/<<.*?>>/, `<<${c.stereotype}>>`) : head.replace(/\s*<<.*?>>/, '');
    else if (c.stereotype) head = head.trimEnd() + ` <<${c.stereotype}>> `;
  }
  if (c.color !== undefined) {
    if (/#\w+/.test(head)) head = c.color ? head.replace(/#\w+/, c.color) : head.replace(/\s*#\w+/, '');
    else if (c.color) head = head.trimEnd() + ` ${c.color} `;
  }
  const out = tail ? head.replace(/\s*$/, ' ') + tail.trimStart() : head.replace(/\s+$/, '');
  if (out === doc.text.slice(l.from, l.to)) return noop();
  return { edits: [{ from: l.from, to: l.to, insert: out }] };
}

function addNote(built: BuiltModel, c: Extract<ClassCommand, { type: 'AddNote' }>, style: Style): EditResult {
  const m = cls(built);
  const target = c.target ? m.classifiers.find((k) => k.name === c.target || k.qualified === c.target) : undefined;
  const cont = target?.parent ?? m.root;
  const line = containerEnd(built, cont);
  const indent = bodyIndent(built, cont, style);
  const text = escapeLabel(c.text ?? 'Notiz');
  const txt = target
    ? `${indent}note ${c.position ?? 'right'} of ${formatName(refName(target, cont))} : ${text}`
    : `${indent}note "${text}" as N${m.flat.filter((e) => e.kind === 'cnote').length + 1}`;
  const e = insertLinesAt(built.doc, line, [txt], style.eol);
  return { edits: [e], focusOffset: e.from };
}

function setText(built: BuiltModel, c: Extract<ClassCommand, { type: 'SetText' }>): EditResult {
  const m = cls(built);
  const e = m.byId.get(c.id);
  if (e?.kind === 'relation')
    return setRelation(built, { type: 'SetRelation', id: c.id, label: c.text }, detectStyle(built));
  if (e?.kind === 'cnote' && !e.stmt.multiline) {
    const l = built.doc.lines[e.firstLine];
    const colon = l.text.indexOf(':');
    const text = escapeLabel(c.text);
    if (colon >= 0) return { edits: [{ from: l.from + colon + 1, to: l.to, insert: ` ${text}` }] };
    const q = l.text.indexOf('"');
    const q2 = l.text.indexOf('"', q + 1);
    if (q >= 0 && q2 > q) return { edits: [{ from: l.from + q + 1, to: l.from + q2, insert: text }] };
  }
  return fail('Text dieses Elements ist nur im Text bearbeitbar');
}

// ---------------------------------------------------------------- Löschen

function deleteElements(built: BuiltModel, c: Extract<ClassCommand, { type: 'Delete' }>): EditResult {
  const m = cls(built);
  const doc = built.doc;
  const stmts = built.diagram.stmts;
  const ranges: { first: number; last: number }[] = [];
  const gone = new Set<ClsClassifier>();
  const collect = (cont: ClsContainer) => {
    for (const ch of cont.children) {
      if (ch.kind === 'classifier') gone.add(ch);
      else if (ch.kind === 'container') collect(ch);
    }
  };
  for (const id of c.ids) {
    const e = m.byId.get(id);
    if (!e) continue;
    if (e.kind === 'classifier') {
      gone.add(e);
      if (e.stmt) ranges.push({ first: attachedStart(doc, stmts, e.firstLine), last: e.lastLine });
    } else if (e.kind === 'container') {
      collect(e);
      ranges.push({ first: attachedStart(doc, stmts, e.firstLine), last: e.endLine >= 0 ? e.endLine : e.lastLine });
    } else if ('stmt' in e && e.stmt) {
      ranges.push({ first: attachedStart(doc, stmts, (e.stmt as Stmt).firstLine), last: (e.stmt as Stmt).lastLine });
    }
  }
  if (gone.size > 0) {
    for (const r of m.relations)
      if ((r.fromClass && gone.has(r.fromClass)) || (r.toClass && gone.has(r.toClass)))
        ranges.push({ first: attachedStart(doc, stmts, r.firstLine), last: r.lastLine });
    for (const e of m.flat)
      if (e.kind === 'cnote' && e.targetClass && gone.has(e.targetClass))
        ranges.push({ first: attachedStart(doc, stmts, e.firstLine), last: e.lastLine });
    for (const s of stmts) {
      if (s.kind === 'member-line') {
        for (const k of gone)
          if (s.owner === k.name || s.owner === k.qualified) ranges.push({ first: s.firstLine, last: s.lastLine });
      }
    }
  }
  const merged = mergeRanges(ranges);
  if (merged.length === 0) return noop();
  let n = 0;
  for (const r of merged) n += r.last - r.first + 1;
  return { edits: merged.map((r) => deleteLines(doc, r)), affectedLines: n };
}

function mergeRanges(r: { first: number; last: number }[]): { first: number; last: number }[] {
  const s = [...r].sort((a, b) => a.first - b.first || b.last - a.last);
  const out: { first: number; last: number }[] = [];
  for (const x of s) {
    const p = out[out.length - 1];
    if (p && x.first <= p.last + 1) p.last = Math.max(p.last, x.last);
    else out.push({ ...x });
  }
  return out;
}

// ---------------------------------------------------------------- Einfügen

function paste(built: BuiltModel, c: Extract<ClassCommand, { type: 'Paste' }>, style: Style): EditResult {
  const m = cls(built);
  const cont = getContainer(m, c.container);
  if (!cont) return fail('Container nicht gefunden');
  const base = c.lines.find((l) => l.trim() !== '');
  const from = base ? /^[ \t]*/.exec(base)![0] : '';
  const indent = bodyIndent(built, cont, style);
  const taken = allNames(m);
  const rename = new Map<string, string>();
  const declRe =
    /^\s*(?:abstract\s+class|abstract|class|interface|enum|annotation|entity|struct|record|exception|protocol|object)\s+("[^"]+"|[^\s{<#]+)/;
  for (const l of c.lines) {
    const dm = declRe.exec(l);
    if (dm && taken.has(dm[1])) {
      rename.set(dm[1], uniqueName(dm[1].replace(/\d+$/, ''), new Set([...taken, ...rename.values()])));
    }
  }
  let out = c.lines.map((l) => reindent(l, from, indent));
  for (const [a, b] of rename) {
    const re = new RegExp(`(?<![\\w"])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w"])`, 'g');
    out = out.map((l) => l.replace(re, b));
  }
  const e = insertLinesAt(built.doc, declInsertLine(built, cont), out, style.eol);
  return { edits: [e], focusOffset: e.from };
}

// ---------------------------------------------------------------- Verteiler

function guard(built: BuiltModel): string | undefined {
  if (built.errors.some((e) => e.message.includes('Container') || e.message.includes('„}“'))) {
    return 'Das Diagramm enthält Strukturfehler; Änderungen sind nur im Text möglich (SY-51).';
  }
  return undefined;
}

export function applyClassCommand(built: BuiltModel, c: ClassCommand): EditResult {
  const g = c.type === 'Delete' ? undefined : guard(built);
  if (g) return fail(g);
  const style = detectStyle(built);
  switch (c.type) {
    case 'AddClassifier':
      return addClassifier(built, c, style);
    case 'AddContainer':
      return addContainer(built, c, style);
    case 'MoveClassifier':
      return moveClassifier(built, c, style);
    case 'AddMember':
      return addMember(built, c, style);
    case 'EditMember':
      return editMember(built, c);
    case 'MoveMember':
      return moveMember(built, c, style);
    case 'DeleteMember':
      return deleteMember(built, c);
    case 'AddRelation':
      return addRelation(built, c, style);
    case 'SetRelation':
      return setRelation(built, c, style);
    case 'ReconnectRelation':
      return reconnect(built, c);
    case 'ChangeKeyword':
      return changeKeyword(built, c);
    case 'SetMembersHidden':
      return setMembersHidden(built, c, style);
    case 'Rename':
      return rename(built, c, style);
    case 'SetClassifierProps':
      return setClassifierProps(built, c, style);
    case 'AddNote':
      return addNote(built, c, style);
    case 'SetText':
      return setText(built, c);
    case 'PlaceRelative':
      return placeRelative(built, c, style);
    case 'Delete':
      return deleteElements(built, c);
    case 'Paste':
      return paste(built, c, style);
  }
}

export type { ClsRelation };
