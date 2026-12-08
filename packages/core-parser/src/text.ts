import type { Line, Token, TokenKind } from './types';

export function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let pos = 0;
  let no = 0;
  const n = text.length;
  while (pos <= n) {
    let i = pos;
    while (i < n && text[i] !== '\n' && text[i] !== '\r') i++;
    let eol: Line['eol'] = '';
    let next = i;
    if (i < n) {
      if (text[i] === '\r' && text[i + 1] === '\n') {
        eol = '\r\n';
        next = i + 2;
      } else {
        eol = text[i] === '\n' ? '\n' : '\r';
        next = i + 1;
      }
    }
    lines.push({ no: no++, from: pos, to: i, next, eol, text: text.slice(pos, i) });
    if (i >= n) break;
    pos = next;
  }
  return lines;
}

const WORD = /[\p{L}\p{N}_$]/u;

/** Verlustfreier Tokenizer: die Tokens einer Zeile decken sie lückenlos ab. */
export function tokenizeLine(line: Line): Token[] {
  const t = line.text;
  const out: Token[] = [];
  const push = (kind: TokenKind, a: number, b: number) => out.push({ kind, from: line.from + a, to: line.from + b });
  let i = 0;
  const trimmed = t.trimStart();
  if (trimmed.startsWith("'") || trimmed.startsWith("/'")) {
    const ws = t.length - trimmed.length;
    if (ws > 0) push('ws', 0, ws);
    push('comment', ws, t.length);
    return out;
  }
  while (i < t.length) {
    const c = t[i];
    const s = i;
    if (c === ' ' || c === '\t') {
      while (i < t.length && (t[i] === ' ' || t[i] === '\t')) i++;
      push('ws', s, i);
    } else if (c === '"') {
      i++;
      while (i < t.length && t[i] !== '"') i++;
      if (i < t.length) i++;
      push('string', s, i);
    } else if (WORD.test(c)) {
      while (i < t.length && WORD.test(t[i])) i++;
      push('word', s, i);
    } else {
      i++;
      push('sym', s, i);
    }
  }
  return out;
}

/** Erkennt das vorherrschende Zeilenende. */
export function dominantEol(lines: Line[]): '\n' | '\r\n' {
  let crlf = 0;
  let lf = 0;
  for (const l of lines) {
    if (l.eol === '\r\n') crlf++;
    else if (l.eol === '\n') lf++;
  }
  return crlf > lf ? '\r\n' : '\n';
}
