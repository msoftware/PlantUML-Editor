import { match, stmt, findEnd, type Ctx } from './common';
import { splitTargets, stripQuotes } from './sequence';
import type { Span, Stmt } from './types';

export const CLASSIFIER_KEYWORDS = [
  'abstract class',
  'abstract',
  'class',
  'interface',
  'enum',
  'annotation',
  'entity',
  'struct',
  'record',
  'exception',
  'protocol',
  'metaclass',
  'stereotype',
  'object',
] as const;
export const CONTAINER_KEYWORDS = [
  'package',
  'namespace',
  'together',
  'rectangle',
  'folder',
  'frame',
  'node',
  'cloud',
  'database',
] as const;

const NM = String.raw`"[^"]+"|[^\s{}<#:",]+`;
const RE_CLASSIFIER = new RegExp(
  String.raw`^(?<indent>\s*)(?<kw>abstract\s+class|abstract|class|interface|enum|annotation|entity|struct|record|exception|protocol|metaclass|stereotype|object)\s+(?<first>${NM})(?<generics><[^<>]*>(?!>))?(?:\s+as\s+(?<second>${NM}))?(?<rest>[^{]*?)(?<open>\s*\{(?<inline>[^}]*\})?)?\s*$`,
  'd',
);
const RE_CONTAINER = new RegExp(
  String.raw`^(?<indent>\s*)(?<kw>${CONTAINER_KEYWORDS.join('|')})(?:\s+(?<name>"[^"]+"|[^\s{<#]+))?(?<rest>[^{]*?)\s*\{\s*$`,
  'd',
);
const RE_CLOSE = /^\s*\}\s*$/;
const RE_NOTE =
  /^(?<indent>\s*)(?<kw>note|hnote|rnote)\s+(?<pos>left|right|top|bottom)(?:\s+of)?(?<targets>\s+(?:"[^"]+"|[^\s",:#]+))?(?<color>\s*#\w+)?(?<colon>\s*:(?<text>.*))?\s*$/d;
const RE_NOTE_AS = /^(?<indent>\s*)note\s+"(?<text>[^"]*)"\s+as\s+(?<id>\S+)\s*$/d;
const RE_NOTE_AS_MULTI = /^(?<indent>\s*)note\s+as\s+(?<id>\S+)\s*$/d;
const RE_NOTE_LINK = /^(?<indent>\s*)note\s+on\s+link(?<colon>\s*:(?<text>.*))?\s*$/d;

const ARROWC = String.raw`(?<left>\|?<\||[<*o#x+^}{])?(?<line>(?:-|\.|=)+(?:(?:up|down|left|right|u|d|l|r|\[[^\]]*\])+(?:-|\.|=)*)?)(?<right>\|>|[>*o#x+^}{])?`;
const RE_RELATION = new RegExp(
  String.raw`^(?<indent>\s*)(?<from>"[^"]+"|[^\s"{}:]+?)(?:\s+(?<m1>"[^"]*"))?\s*(?<arrow>${ARROWC})\s*(?:(?<m2>"[^"]*")\s+)?(?<to>"[^"]+"|[^\s"{}:]+)(?<rest>\s*(?::\s*(?<label>.*))?)$`,
  'd',
);
const RE_MEMBER_LINE = new RegExp(String.raw`^(?<indent>\s*)(?<owner>${NM})\s*:\s*(?<text>.*)$`, 'd');

export function classifyMember(text: string): string {
  const t = text.trim();
  if (t === '') return 'blank';
  if (t.startsWith("'")) return 'comment';
  if (/^(--|\.\.|==|__)/.test(t)) return 'separator';
  return /\(/.test(t) ? 'method' : 'attribute';
}

export function parseClassLine(ctx: Ctx, i: number): Stmt | null {
  const line = ctx.lines[i];
  if (RE_CLOSE.test(line.text)) return stmt('container-end', i, i);

  let m = match(line, RE_CLASSIFIER);
  if (m) {
    const first = m.text('first')!;
    const second = m.text('second');
    const firstSpan = m.span('first')!;
    const secondSpan = m.span('second');
    let id: string;
    let display: string;
    let idSpan: Span;
    if (second === undefined) {
      id = stripQuotes(first);
      display = id;
      idSpan = firstSpan;
    } else if (first.startsWith('"') || !second.startsWith('"')) {
      display = stripQuotes(first);
      id = stripQuotes(second);
      idSpan = secondSpan!;
    } else {
      id = first;
      idSpan = firstSpan;
      display = stripQuotes(second);
    }
    const open = m.text('open');
    let last = i;
    const members: { line: number; text: string; kind: string }[] = [];
    let bodyOpenLine = -1;
    let bodyCloseLine = -1;
    if (open !== undefined) {
      if (m.text('inline') !== undefined) {
        // `class A { }` in einer Zeile
        bodyOpenLine = bodyCloseLine = i;
      } else {
        const e = findEnd(ctx, i + 1, RE_CLOSE);
        if (e < 0) {
          return stmt('classifier', i, i, {
            ...fields(m, id, display, idSpan, second),
            error: 'Klassenrumpf nicht geschlossen',
          });
        }
        bodyOpenLine = i;
        bodyCloseLine = e;
        last = e;
        for (let j = i + 1; j < e; j++) {
          members.push({ line: j, text: ctx.lines[j].text, kind: classifyMember(ctx.lines[j].text) });
        }
      }
    }
    const s = stmt('classifier', i, last, {
      ...fields(m, id, display, idSpan, second),
      members,
      bodyOpenLine,
      bodyCloseLine,
    });
    return s;
  }

  m = match(line, RE_CONTAINER);
  if (m) {
    const name = m.text('name');
    return stmt('container-start', i, i, {
      keyword: m.text('kw'),
      id: name ? stripQuotes(name) : undefined,
      nameSpan: m.span('name'),
      keywordSpan: m.span('kw'),
      rest: m.text('rest'),
    });
  }

  m = match(line, RE_NOTE_AS);
  if (m) return stmt('note', i, i, { form: 'as', id: m.text('id'), text: m.text('text'), multiline: false });
  m = match(line, RE_NOTE_AS_MULTI);
  if (m) {
    const e = findEnd(ctx, i + 1, /^\s*end\s*note\s*$/i);
    if (e >= 0) return stmt('note', i, e, { form: 'as', id: m.text('id'), multiline: true });
  }
  m = match(line, RE_NOTE_LINK);
  if (m) {
    if (m.text('colon') !== undefined)
      return stmt('note', i, i, { form: 'link', text: m.text('text')?.trim(), multiline: false });
    const e = findEnd(ctx, i + 1, /^\s*end\s*note\s*$/i);
    if (e >= 0) return stmt('note', i, e, { form: 'link', multiline: true });
  }
  m = match(line, RE_NOTE);
  if (m) {
    const multi = m.text('colon') === undefined;
    let last = i;
    if (multi) {
      const e = findEnd(ctx, i + 1, /^\s*end\s*(h|r)?note\s*$/i);
      if (e < 0) return null;
      last = e;
    }
    const tg = m.span('targets');
    return stmt('note', i, last, {
      form: 'of',
      keyword: m.text('kw'),
      position: m.text('pos'),
      targets: tg ? splitTargets(m.text('targets')!, tg.from) : [],
      multiline: multi,
      text: multi ? undefined : m.text('text')?.trim(),
    });
  }

  m = match(line, RE_RELATION);
  if (m && /[-.=]/.test(m.text('arrow') ?? '')) {
    const from = m.text('from')!;
    const to = m.text('to')!;
    return stmt('relation', i, i, {
      from: stripQuotes(from),
      to: stripQuotes(to),
      fromSpan: m.span('from'),
      toSpan: m.span('to'),
      arrow: m.text('arrow'),
      arrowSpan: m.span('arrow'),
      left: m.text('left'),
      right: m.text('right'),
      lineText: m.text('line'),
      lineSpan: m.span('line'),
      leftSpan: m.span('left'),
      rightSpan: m.span('right'),
      mult1: m.text('m1'),
      mult2: m.text('m2'),
      mult1Span: m.span('m1'),
      mult2Span: m.span('m2'),
      label: m.text('label')?.trim(),
      labelSpan: m.span('label'),
    });
  }

  m = match(line, RE_MEMBER_LINE);
  if (m) {
    return stmt('member-line', i, i, {
      owner: stripQuotes(m.text('owner')!),
      ownerSpan: m.span('owner'),
      text: m.text('text'),
      textSpan: m.span('text'),
    });
  }
  return null;
}

function fields(
  m: ReturnType<typeof match> & object,
  id: string,
  display: string,
  idSpan: Span,
  second: string | undefined,
) {
  const rest = m.text('rest') ?? '';
  return {
    keyword: m.text('kw')!.replace(/\s+/g, ' '),
    keywordSpan: m.span('kw'),
    id,
    display,
    hasAlias: second !== undefined,
    idSpan,
    firstSpan: m.span('first'),
    secondSpan: m.span('second'),
    generics: m.text('generics'),
    stereotype: /<<\s*(.*?)\s*>>/.exec(rest)?.[1],
    color: /(#\w+)/.exec(rest)?.[1],
    openSpan: m.span('open'),
  };
}
