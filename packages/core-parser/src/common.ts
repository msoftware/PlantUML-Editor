import type { Line, Span, Stmt } from './types';

export interface Ctx {
  lines: Line[];
  /** Erste Zeile NACH dem Diagrammkörper (Zeile von @enduml bzw. Dateiende). */
  end: number;
}

export interface M {
  m: RegExpExecArray;
  line: Line;
  /** Absoluter Bereich einer benannten Gruppe (undefined wenn nicht beteiligt). */
  span(name: string): Span | undefined;
  text(name: string): string | undefined;
}

/** Wendet einen `d`-Regex auf eine Zeile an und liefert absolute Bereiche. */
export function match(line: Line, re: RegExp): M | null {
  const m = re.exec(line.text) as (RegExpExecArray & { indices?: RegExpIndicesArray }) | null;
  if (!m || !m.indices) return null;
  const ind = m.indices;
  return {
    m,
    line,
    span(name) {
      const r = ind.groups?.[name];
      return r ? { from: line.from + r[0], to: line.from + r[1] } : undefined;
    },
    text(name) {
      return m.groups?.[name];
    },
  };
}

const stmt = (kind: string, first: number, last: number, extra: object = {}): Stmt => ({
  kind,
  firstLine: first,
  lastLine: last,
  ...extra,
});
export { stmt };

const RE_BLANK = /^\s*$/;
const RE_LINE_COMMENT = /^\s*'/;
const RE_BLOCK_COMMENT_START = /^\s*\/'/;
const RE_PRE = /^\s*!(?<dir>\w+)/d;
const RE_SKIN = /^\s*(skinparam|!theme)\b/i;
const RE_STYLE = /^\s*<style>/i;
const RE_SETTING =
  /^\s*(?<kw>left to right direction|top to bottom direction|scale|mainframe|allowmixing|allow_mixing|hide|show|remove|restore|set|!pragma)\b/di;
const RE_TEXTBLOCK =
  /^\s*(?<kw>title|header|footer|legend|caption|center header|center footer|left header|right header|left footer|right footer)(?<arg>\b.*)?$/di;

/** Findet das Ende eines Blockkommentars, der in Zeile `i` beginnt. */
function blockCommentEnd(ctx: Ctx, i: number): number {
  let j = i;
  // Beginn nach dem öffnenden /'
  const first = ctx.lines[j].text;
  const startIdx = first.indexOf("/'") + 2;
  if (first.indexOf("'/", startIdx) >= 0) return j;
  for (j = i + 1; j < ctx.end; j++) if (ctx.lines[j].text.includes("'/")) return j;
  return ctx.end - 1;
}

/** Sucht ab Zeile `from` die erste Zeile, die `endRe` erfüllt; sonst -1. */
export function findEnd(ctx: Ctx, from: number, endRe: RegExp): number {
  for (let j = from; j < ctx.end; j++) if (endRe.test(ctx.lines[j].text)) return j;
  return -1;
}

/** Gemeinsame Anweisungen, die für alle Diagrammtypen gelten. */
export function parseCommon(ctx: Ctx, i: number): Stmt | null {
  const line = ctx.lines[i];
  const t = line.text;
  if (RE_BLANK.test(t)) return stmt('blank', i, i);
  if (RE_BLOCK_COMMENT_START.test(t)) return stmt('comment', i, blockCommentEnd(ctx, i), { block: true });
  if (RE_LINE_COMMENT.test(t)) return stmt('comment', i, i);
  if (RE_STYLE.test(t)) {
    const e = findEnd(ctx, i, /<\/style>/i);
    return stmt('opaque', i, e < 0 ? ctx.end - 1 : e, { reason: 'style' });
  }
  const pre = match(line, RE_PRE);
  if (pre) {
    const dir = pre.text('dir')!.toLowerCase();
    const blocks: Record<string, RegExp> = {
      procedure: /^\s*!endprocedure\b/i,
      function: /^\s*!endfunction\b/i,
      unquoted: /^\s*!(endprocedure|endfunction)\b/i,
      definelong: /^\s*!enddefinelong\b/i,
      startsub: /^\s*!endsub\b/i,
      assert: /^$/,
    };
    if (dir !== 'assert' && blocks[dir]) {
      const e = findEnd(ctx, i + 1, blocks[dir]);
      return stmt('opaque', i, e < 0 ? i : e, { reason: 'preprocessor', directive: dir });
    }
    return stmt('opaque', i, i, { reason: 'preprocessor', directive: dir });
  }
  if (RE_SKIN.test(t)) {
    // skinparam Name { ... } mehrzeilig
    if (/\{\s*$/.test(t)) {
      const e = findEnd(ctx, i + 1, /^\s*\}\s*$/);
      return stmt('skinparam', i, e < 0 ? i : e);
    }
    return stmt('skinparam', i, i);
  }
  const tb = match(line, RE_TEXTBLOCK);
  if (tb) {
    const kw = tb.text('kw')!.toLowerCase();
    const arg = (tb.text('arg') ?? '').trim();
    const multi = arg === '' || (!/^[:\s]/.test(tb.text('arg') ?? ' ') && false);
    if (multi && kw !== 'caption') {
      const base = kw.split(' ').pop()!;
      const endRe = new RegExp(`^\\s*(end\\s*${base}|end)\\s*$`, 'i');
      const e = findEnd(ctx, i + 1, endRe);
      if (e >= 0) return stmt('textblock', i, e, { keyword: kw, multiline: true });
    }
    return stmt('textblock', i, i, { keyword: kw, multiline: false });
  }
  const st = match(line, RE_SETTING);
  if (st) return stmt('setting', i, i, { keyword: st.text('kw')!.toLowerCase() });
  return null;
}
