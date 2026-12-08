import { parseCommon, type Ctx } from './common';
import { parseClassLine } from './class';
import { parseSequenceLine, RE_MESSAGE } from './sequence';
import { dominantEol, splitLines, tokenizeLine } from './text';
import type { CstDocument, Diagram, DiagramType, Line, Stmt } from './types';

export * from './types';
export { splitLines, tokenizeLine, dominantEol } from './text';
export { match, type Ctx } from './common';
export * from './sequence';
export * from './class';

const RE_START = /^\s*@start(?<kw>\w+)/i;
const RE_END = /^\s*@end(\w+)/i;

const CLASS_HINT =
  /^\s*(abstract|class|interface|enum|annotation|struct|record|exception|protocol|metaclass|stereotype|package|namespace|together|object|map)\b/;
const CLASS_ARROW = /^\s*\S+\s+(?:"[^"]*"\s+)?(?:<\||[*o#x+^}{])?(?:-|\.)+(?:\||[>*o#x+^}{])?\s*(?:"[^"]*"\s+)?\S+/;

/** Heuristische Typerkennung (die Engine bleibt maßgeblich, siehe Statusleiste). */
export function detectType(startKeyword: string, lines: Line[], from: number, to: number): DiagramType {
  if (startKeyword.toLowerCase() !== 'uml') return 'other';
  let seq = 0;
  let cls = 0;
  let other = 0;
  for (let i = from; i < to; i++) {
    const t = lines[i].text;
    if (/^\s*('|$)/.test(t)) continue;
    if (
      /^\s*(state|usecase|component|artifact|start|stop|if\s*\(|:.*;$|\(\*\)|label|agent|archimate)\b/.test(t) ||
      /^\s*:.*;\s*$/.test(t)
    ) {
      other++;
      continue;
    }
    if (
      /^\s*(participant|boundary|control|collections|queue|activate|deactivate|autonumber|alt|opt|loop|break|critical|ref\s+over|return)\b/.test(
        t,
      ) ||
      /^\s*==.*==\s*$/.test(t)
    ) {
      seq += 2;
      continue;
    }
    if (CLASS_HINT.test(t) && !/^\s*(object|map)\b/.test(t) && !/^\s*(package|namespace|together)\b/.test(t)) {
      cls += 2;
      continue;
    }
    if (/^\s*(package|namespace|together)\b/.test(t)) {
      cls += 1;
      continue;
    }
    if (/^\s*(actor|entity|database)\b/.test(t)) {
      // mehrdeutig; ein Rumpf `{ … }` gibt es nur im Klassendiagramm, sonst zählt es schwach für Sequenz
      if (/\{\s*$/.test(t)) cls += 2;
      else seq += 0.1;
      continue;
    }
    if (/<\||\|>|\*--|--\*|o--|--o|\.\.>|<\.\./.test(t) && CLASS_ARROW.test(t)) {
      cls += 2;
      continue;
    }
    const mm = RE_MESSAGE.exec(t);
    if (mm && mm.groups && /[<>\\/]/.test(mm.groups.arrow) && (mm.groups.from || mm.groups.to)) {
      seq += /^-{2,}/.test(mm.groups.arrow.replace(/^[ox<]+/, '')) ? 0.6 : 1;
      continue;
    }
    if (CLASS_ARROW.test(t)) cls += 0.5;
  }
  if (other > 0 && other >= seq && other >= cls) return 'other';
  if (cls > seq) return 'class';
  if (seq > 0) return 'sequence';
  return cls > 0 ? 'class' : 'sequence';
}

function parseBody(lines: Line[], from: number, to: number, type: DiagramType): Stmt[] {
  const ctx: Ctx = { lines, end: to };
  const out: Stmt[] = [];
  let i = from;
  while (i < to) {
    let s = parseCommon(ctx, i);
    if (!s) {
      if (type === 'sequence') s = parseSequenceLine(ctx, i);
      else if (type === 'class') s = parseClassLine(ctx, i);
    }
    if (!s) s = { kind: 'unknown', firstLine: i, lastLine: i };
    out.push(s);
    i = s.lastLine + 1;
  }
  return out;
}

export function parseDocument(text: string): CstDocument {
  const bom = text.charCodeAt(0) === 0xfeff;
  const lines = splitLines(text);
  const diagrams: Diagram[] = [];
  let i = 0;
  while (i < lines.length) {
    const sm = RE_START.exec(lines[i].text.replace(/^\uFEFF/, ''));
    if (!sm) {
      i++;
      continue;
    }
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (RE_END.test(lines[j].text)) {
        end = j;
        break;
      }
      if (RE_START.test(lines[j].text)) break; // neuer Block ohne Ende
    }
    const bodyEnd = end >= 0 ? end : lines.length;
    // Ein abschließendes leeres „Dateiende“-Pseudoline nicht als Anweisung zählen
    const effEnd = end < 0 && lines[lines.length - 1].text === '' ? lines.length - 1 : bodyEnd;
    const kw = sm.groups!.kw;
    const type = detectType(kw, lines, i + 1, effEnd);
    diagrams.push({
      startLine: i,
      endLine: end,
      startKeyword: kw,
      type,
      stmts: type === 'other' ? [] : parseBody(lines, i + 1, effEnd, type),
    });
    i = (end >= 0 ? end : effEnd) + 1;
  }
  return {
    text,
    bom,
    lines,
    eol: dominantEol(lines),
    diagrams,
    tokens: lines.map(tokenizeLine),
  };
}

/** Setzt den Text aus den Tokens + Zeilenenden zusammen (Round-Trip, SY-01). */
export function printDocument(doc: CstDocument): string {
  let out = '';
  for (let i = 0; i < doc.lines.length; i++) {
    const l = doc.lines[i];
    let cursor = l.from;
    for (const t of doc.tokens[i]) {
      if (t.from !== cursor) throw new Error(`Token-Lücke in Zeile ${i + 1}`);
      out += doc.text.slice(t.from, t.to);
      cursor = t.to;
    }
    if (cursor !== l.to) throw new Error(`Token-Lücke am Zeilenende ${i + 1}`);
    out += l.eol;
  }
  return out;
}
