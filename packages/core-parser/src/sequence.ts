import { match, stmt, findEnd, type Ctx } from './common';
import type { Span, Stmt } from './types';

export const PARTICIPANT_KINDS = [
  'participant',
  'actor',
  'boundary',
  'control',
  'entity',
  'database',
  'collections',
  'queue',
] as const;
export const FRAGMENT_KINDS = ['alt', 'opt', 'loop', 'par', 'par2', 'break', 'critical', 'group'] as const;

const NAME = String.raw`"[^"]+"|[^\s"<>\-:\[\]]+`;

const RE_PARTICIPANT = new RegExp(
  String.raw`^(?<indent>\s*)(?<kw>${PARTICIPANT_KINDS.join('|')})\s+(?<first>${NAME})(?:\s+as\s+(?<second>${NAME}))?(?<rest>\s.*)?$`,
  'd',
);

// Pfeil: optionale Kopf-/Schwanzmarker, Linie (ggf. mit [#farbe]) und Spitze
const ARROW = String.raw`(?:[ox](?=<)|[ox](?=-))?(?:<<|<\\\\|<\\|<\/\/|<\/|<)?(?:-+|-+\[[^\]]*\]-*)(?:>>|\\\\|\\|\/\/|\/|>)?(?:[ox](?![\w]))?`;
export const RE_MESSAGE = new RegExp(
  String.raw`^(?<indent>\s*)(?<from>${NAME}|\[[*o]?|\]|)(?<sp1>\s*)(?<arrow>${ARROW})(?<sp2>\s*)(?<to>${NAME}|\]|\[[*o]?|)(?<act>\s*(?:\+\+|--|\*\*|!!|\+|\*|!)(?:\s*#\w+)?)?(?<rest>\s*(?::(?<label>.*))?)$`,
  'd',
);
const RE_ARROW_VALID = /[<>\\/]|[ox]$|^[ox]/;

const RE_ACTIVATION =
  /^(?<indent>\s*)(?<kw>activate|deactivate|destroy|create)\s+(?<target>"[^"]+"|[^\s"]+)(?<rest>.*)$/d;
const RE_RETURN = /^\s*return\b/;
const RE_FRAG = new RegExp(String.raw`^(?<indent>\s*)(?<kw>${FRAGMENT_KINDS.join('|')})(?<cond>(?:\s.*)?)$`, 'd');
const RE_ELSE = /^(?<indent>\s*)(?<kw>else|and)(?<cond>(?:\s.*)?)$/d;
const RE_END = /^\s*end\s*$/i;
const RE_BOX = /^(?<indent>\s*)box(?<arg>(?:\s.*)?)$/d;
const RE_END_BOX = /^\s*end\s*box\s*$/i;
const RE_NOTE =
  /^(?<indent>\s*)(?<kw>note|hnote|rnote)\s+(?<pos>left|right|over|across)(?:\s+of)?(?<targets>(?:\s+(?:"[^"]+"|[^\s",:#]+)(?:\s*,\s*(?:"[^"]+"|[^\s",:#]+))*)?)?(?<color>\s*#\w+)?(?<colon>\s*:(?<text>.*))?\s*$/d;
const RE_REF = /^(?<indent>\s*)ref\s+over\s+(?<targets>[^:]*?)(?<colon>\s*:(?<text>.*))?\s*$/d;
const RE_DIVIDER = /^(?<indent>\s*)==(?<text>.*?)==\s*$/d;
const RE_DELAY = /^(?<indent>\s*)\.\.\.(?<text>.*?)(\.\.\.)?\s*$/d;
const RE_SPACE = /^(?<indent>\s*)\|\|(?:\d+\|\||\|)\s*$/d;
const RE_AUTONUMBER = /^\s*autonumber\b/;

export const stripQuotes = (s: string) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s);

/** Zerlegt eine Ziel-Liste `A, "B C"` in Namen mit Bereichen. */
export function splitTargets(text: string, base: number): { name: string; span: Span }[] {
  const out: { name: string; span: Span }[] = [];
  const re = /"[^"]+"|[^\s",]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({ name: stripQuotes(m[0]), span: { from: base + m.index, to: base + m.index + m[0].length } });
  }
  return out;
}

export function parseSequenceLine(ctx: Ctx, i: number): Stmt | null {
  const line = ctx.lines[i];
  let m = match(line, RE_PARTICIPANT);
  if (m) {
    const first = m.text('first')!;
    const second = m.text('second');
    const firstSpan = m.span('first')!;
    const secondSpan = m.span('second');
    let id: string;
    let display: string;
    let idSpan: Span;
    let displaySpan: Span;
    if (second === undefined) {
      id = stripQuotes(first);
      display = id;
      idSpan = firstSpan;
      displaySpan = firstSpan;
    } else if (first.startsWith('"') || !second.startsWith('"')) {
      // "Display" as id   |   Display as id
      display = stripQuotes(first);
      displaySpan = firstSpan;
      id = stripQuotes(second);
      idSpan = secondSpan!;
    } else {
      // id as "Display"
      id = first;
      idSpan = firstSpan;
      display = stripQuotes(second);
      displaySpan = secondSpan!;
    }
    const rest = m.text('rest') ?? '';
    const stereo = /<<\s*(.*?)\s*>>/.exec(rest)?.[1];
    const color = /(#[\w]+(?:\/#?\w+)?)/.exec(rest)?.[1];
    const order = /\border\s+(-?\d+)/.exec(rest)?.[1];
    return stmt('participant', i, i, {
      keyword: m.text('kw'),
      id,
      display,
      hasAlias: second !== undefined,
      idSpan,
      displaySpan,
      firstSpan,
      secondSpan,
      keywordSpan: m.span('kw'),
      restSpan: m.span('rest'),
      stereotype: stereo,
      color,
      order: order === undefined ? undefined : Number(order),
    });
  }
  if (RE_AUTONUMBER.test(line.text)) return stmt('autonumber', i, i);
  if (RE_RETURN.test(line.text)) return stmt('return', i, i);
  m = match(line, RE_ACTIVATION);
  if (m) {
    return stmt('activation', i, i, {
      keyword: m.text('kw'),
      target: stripQuotes(m.text('target')!),
      targetSpan: m.span('target'),
    });
  }
  m = match(line, RE_DIVIDER);
  if (m) return stmt('divider', i, i, { text: m.text('text')?.trim() });
  m = match(line, RE_SPACE);
  if (m) return stmt('space', i, i);
  m = match(line, RE_DELAY);
  if (m) return stmt('delay', i, i);
  m = match(line, RE_END_BOX);
  if (m) return stmt('box-end', i, i);
  m = match(line, RE_BOX);
  if (m) return stmt('box-start', i, i, { arg: m.text('arg')?.trim() });
  if (RE_END.test(line.text)) return stmt('end', i, i);
  m = match(line, RE_ELSE);
  if (m)
    return stmt('else', i, i, {
      keyword: m.text('kw'),
      cond: m.text('cond')?.trim(),
      kwSpan: m.span('kw'),
      condSpan: m.span('cond'),
    });
  m = match(line, RE_FRAG);
  if (m) {
    return stmt('fragment-start', i, i, {
      keyword: m.text('kw'),
      cond: m.text('cond')?.trim(),
      kwSpan: m.span('kw'),
      condSpan: m.span('cond'),
    });
  }
  m = match(line, RE_REF);
  if (m) {
    const mm = m;
    const refTargets = () => {
      const sp = mm.span('targets');
      return sp ? splitTargets(mm.text('targets')!, sp.from) : [];
    };
    const colon = m.text('colon');
    if (colon === undefined) {
      const e = findEnd(ctx, i + 1, /^\s*end\s*ref\s*$/i);
      return stmt('ref', i, e < 0 ? i : e, { multiline: true, targets: refTargets() });
    }
    return stmt('ref', i, i, { multiline: false, text: m.text('text')?.trim(), targets: refTargets() });
  }
  m = match(line, RE_NOTE);
  if (m) {
    const tgSpan = m.span('targets');
    const targets = tgSpan ? splitTargets(m.text('targets')!, tgSpan.from) : [];
    const multi = m.text('colon') === undefined;
    let last = i;
    if (multi) {
      const e = findEnd(ctx, i + 1, /^\s*end\s*(h|r)?note\s*$/i);
      if (e < 0) return null; // kein Ende: als unbekannt behandeln
      last = e;
    }
    return stmt('note', i, last, {
      keyword: m.text('kw'),
      position: m.text('pos'),
      targets,
      multiline: multi,
      text: multi ? undefined : m.text('text')?.trim(),
    });
  }
  m = match(line, RE_MESSAGE);
  if (m) {
    const arrow = m.text('arrow')!;
    const from = m.text('from') ?? '';
    const to = m.text('to') ?? '';
    if (arrow && RE_ARROW_VALID.test(arrow) && (from || to)) {
      const fromIsBound = from === '[' || from === ']' || /^\[[*o]$/.test(from);
      const toIsBound = to === '[' || to === ']' || /^\[[*o]$/.test(to);
      // ein Ende darf leer sein, wenn das andere eine [ ] Grenze ist
      const ok = (from && to) || (from && !to && arrow.includes('>')) || (!from && to);
      if (ok || fromIsBound || toIsBound) {
        const act = m.text('act');
        return stmt('message', i, i, {
          from: stripQuotes(from),
          to: stripQuotes(to),
          fromSpan: m.span('from'),
          toSpan: m.span('to'),
          arrow,
          arrowSpan: m.span('arrow'),
          activation: act?.trim().split(/\s+/)[0],
          actSpan: m.span('act'),
          label: m.text('label')?.trim(),
          labelSpan: m.span('label'),
          incoming: from === '[' || from.startsWith('['),
          outgoing: to === ']' || to.startsWith('['),
        });
      }
    }
  }
  return null;
}
