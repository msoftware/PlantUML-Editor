import type { BuiltModel } from '@puml/core-model';
import { escapeLabel, fail, indentOf, insertLinesAt, deleteLines, noop, detectStyle, type EditResult } from './util';

export type DiagramCommand =
  | { type: 'SetTitle'; text: string }
  | { type: 'SetTextBlock'; keyword: 'header' | 'footer' | 'legend'; text: string }
  | { type: 'SetTheme'; theme: string }
  | { type: 'SetAutonumber'; enabled: boolean }
  | { type: 'SetHideEmptyMembers'; enabled: boolean }
  | { type: 'SetSkinparam'; name: string; value: string };

export interface DiagramProps {
  title?: string;
  header?: string;
  footer?: string;
  theme?: string;
  autonumber: boolean;
  hideEmptyMembers: boolean;
  skinparams: Record<string, string>;
}

export function readDiagramProps(built: BuiltModel): DiagramProps {
  const props: DiagramProps = { autonumber: false, hideEmptyMembers: false, skinparams: {} };
  const doc = built.doc;
  for (const s of built.diagram?.stmts ?? []) {
    const t = doc.lines[s.firstLine].text.trim();
    if (s.kind === 'textblock' && !s.multiline) {
      const m = /^(\S+(?:\s+\S+)?)\s+(.*)$/.exec(t);
      const kw = s.keyword as string;
      if (m && (kw === 'title' || kw === 'header' || kw === 'footer')) props[kw] = t.slice(kw.length).trim();
    } else if (s.kind === 'autonumber') props.autonumber = true;
    else if (s.kind === 'setting' && /^hide\s+empty\s+members/i.test(t)) props.hideEmptyMembers = true;
    else if (s.kind === 'skinparam') {
      const m = /^skinparam\s+(\S+)\s+(.+)$/i.exec(t);
      if (m && !m[2].endsWith('{')) props.skinparams[m[1]] = m[2];
    } else if (s.kind === 'opaque' && s.directive === 'theme') props.theme = t.replace(/^!theme\s+/i, '');
  }
  return props;
}

export function applyDiagramCommand(built: BuiltModel, c: DiagramCommand): EditResult {
  if (!built.diagram) return fail('Kein Diagramm');
  const doc = built.doc;
  const style = detectStyle(built);
  const top = built.diagram.startLine + 1;
  const stmts = built.diagram.stmts;
  const insertTop = (line: string): EditResult => {
    const e = insertLinesAt(doc, top, [line], style.eol);
    return { edits: [e], focusOffset: e.from };
  };
  const bodyIndent = '';
  switch (c.type) {
    case 'SetTitle':
    case 'SetTextBlock': {
      const kw = c.type === 'SetTitle' ? 'title' : c.keyword;
      const s = stmts.find((x) => x.kind === 'textblock' && x.keyword === kw);
      const text = escapeLabel(c.type === 'SetTitle' ? c.text : c.text);
      if (s && s.multiline) return fail(`Mehrzeiliger ${kw} ist nur im Text bearbeitbar`);
      if (s) {
        if (text.trim() === '') return { edits: [deleteLines(doc, { first: s.firstLine, last: s.lastLine })] };
        const l = doc.lines[s.firstLine];
        return { edits: [{ from: l.from, to: l.to, insert: `${indentOf(l)}${kw} ${text}` }] };
      }
      if (text.trim() === '') return noop();
      return insertTop(`${bodyIndent}${kw} ${text}`);
    }
    case 'SetTheme': {
      const s = stmts.find((x) => x.kind === 'opaque' && x.directive === 'theme');
      if (s) {
        const l = doc.lines[s.firstLine];
        if (!c.theme) return { edits: [deleteLines(doc, { first: s.firstLine, last: s.lastLine })] };
        return { edits: [{ from: l.from, to: l.to, insert: `!theme ${c.theme}` }] };
      }
      return c.theme ? insertTop(`!theme ${c.theme}`) : noop();
    }
    case 'SetAutonumber': {
      const s = stmts.find((x) => x.kind === 'autonumber');
      if (c.enabled) return s ? noop() : insertTop('autonumber');
      return s ? { edits: [deleteLines(doc, { first: s.firstLine, last: s.lastLine })] } : noop();
    }
    case 'SetHideEmptyMembers': {
      const s = stmts.find(
        (x) => x.kind === 'setting' && /^hide\s+empty\s+members/i.test(doc.lines[x.firstLine].text.trim()),
      );
      if (c.enabled) return s ? noop() : insertTop('hide empty members');
      return s ? { edits: [deleteLines(doc, { first: s.firstLine, last: s.lastLine })] } : noop();
    }
    case 'SetSkinparam': {
      const s = stmts.find(
        (x) =>
          x.kind === 'skinparam' &&
          new RegExp(`^\\s*skinparam\\s+${c.name}\\s+\\S`, 'i').test(doc.lines[x.firstLine].text) &&
          x.firstLine === x.lastLine,
      );
      if (s) {
        const l = doc.lines[s.firstLine];
        if (c.value === '') return { edits: [deleteLines(doc, { first: s.firstLine, last: s.lastLine })] };
        return { edits: [{ from: l.from, to: l.to, insert: `${indentOf(l)}skinparam ${c.name} ${c.value}` }] };
      }
      return c.value ? insertTop(`skinparam ${c.name} ${c.value}`) : noop();
    }
  }
}
