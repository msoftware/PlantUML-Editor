import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { HighlightStyle, StreamLanguage, syntaxHighlighting, type StringStream } from '@codemirror/language';
import { linter, type Diagnostic } from '@codemirror/lint';
import type { Extension } from '@codemirror/state';
import { tags as t } from '@lezer/highlight';

export const COMMON_KEYWORDS = [
  '@startuml',
  '@enduml',
  'title',
  'header',
  'footer',
  'legend',
  'endlegend',
  'caption',
  'skinparam',
  'hide',
  'show',
  'left to right direction',
  'top to bottom direction',
  'scale',
  'autonumber',
  'newpage',
  'end',
  'note',
  'end note',
  'as',
];
export const SEQUENCE_KEYWORDS = [
  'participant',
  'actor',
  'boundary',
  'control',
  'entity',
  'database',
  'collections',
  'queue',
  'activate',
  'deactivate',
  'destroy',
  'create',
  'return',
  'alt',
  'else',
  'opt',
  'loop',
  'par',
  'and',
  'break',
  'critical',
  'group',
  'box',
  'end box',
  'ref over',
  'note left of',
  'note right of',
  'note over',
  'hnote',
  'rnote',
  'order',
  'autoactivate',
  'activate',
  'hide footbox',
];
export const CLASS_KEYWORDS = [
  'class',
  'abstract class',
  'abstract',
  'interface',
  'enum',
  'annotation',
  'entity',
  'struct',
  'record',
  'exception',
  'protocol',
  'package',
  'namespace',
  'together',
  'rectangle',
  'folder',
  'frame',
  'extends',
  'implements',
  'hide empty members',
  'set namespaceSeparator',
  'note left of',
  'note right of',
  'note top of',
  'note bottom of',
  'note on link',
  '{static}',
  '{abstract}',
];
export const PREPROCESSOR = [
  '!include',
  '!includeurl',
  '!include_many',
  '!include_once',
  '!define',
  '!undef',
  '!if',
  '!ifdef',
  '!ifndef',
  '!else',
  '!endif',
  '!procedure',
  '!endprocedure',
  '!function',
  '!endfunction',
  '!theme',
  '!pragma',
  '!define',
];

export const COLOR_NAMES = [
  'AliceBlue',
  'AntiqueWhite',
  'Aqua',
  'Aquamarine',
  'Azure',
  'Beige',
  'Bisque',
  'Black',
  'BlanchedAlmond',
  'Blue',
  'BlueViolet',
  'Brown',
  'BurlyWood',
  'CadetBlue',
  'Chartreuse',
  'Chocolate',
  'Coral',
  'CornflowerBlue',
  'Cornsilk',
  'Crimson',
  'Cyan',
  'DarkBlue',
  'DarkCyan',
  'DarkGoldenRod',
  'DarkGray',
  'DarkGreen',
  'DarkKhaki',
  'DarkMagenta',
  'DarkOliveGreen',
  'DarkOrange',
  'DarkOrchid',
  'DarkRed',
  'DarkSalmon',
  'DarkSeaGreen',
  'DarkSlateBlue',
  'DarkSlateGray',
  'DarkTurquoise',
  'DarkViolet',
  'DeepPink',
  'DeepSkyBlue',
  'DimGray',
  'DodgerBlue',
  'FireBrick',
  'FloralWhite',
  'ForestGreen',
  'Fuchsia',
  'Gainsboro',
  'GhostWhite',
  'Gold',
  'GoldenRod',
  'Gray',
  'Green',
  'GreenYellow',
  'HoneyDew',
  'HotPink',
  'IndianRed',
  'Indigo',
  'Ivory',
  'Khaki',
  'Lavender',
  'LavenderBlush',
  'LawnGreen',
  'LemonChiffon',
  'LightBlue',
  'LightCoral',
  'LightCyan',
  'LightGoldenRodYellow',
  'LightGray',
  'LightGreen',
  'LightPink',
  'LightSalmon',
  'LightSeaGreen',
  'LightSkyBlue',
  'LightSlateGray',
  'LightSteelBlue',
  'LightYellow',
  'Lime',
  'LimeGreen',
  'Linen',
  'Magenta',
  'Maroon',
  'MediumAquaMarine',
  'MediumBlue',
  'MediumOrchid',
  'MediumPurple',
  'MediumSeaGreen',
  'MediumSlateBlue',
  'MediumSpringGreen',
  'MediumTurquoise',
  'MediumVioletRed',
  'MidnightBlue',
  'MintCream',
  'MistyRose',
  'Moccasin',
  'NavajoWhite',
  'Navy',
  'OldLace',
  'Olive',
  'OliveDrab',
  'Orange',
  'OrangeRed',
  'Orchid',
  'PaleGoldenRod',
  'PaleGreen',
  'PaleTurquoise',
  'PaleVioletRed',
  'PapayaWhip',
  'PeachPuff',
  'Peru',
  'Pink',
  'Plum',
  'PowderBlue',
  'Purple',
  'Red',
  'RosyBrown',
  'RoyalBlue',
  'SaddleBrown',
  'Salmon',
  'SandyBrown',
  'SeaGreen',
  'SeaShell',
  'Sienna',
  'Silver',
  'SkyBlue',
  'SlateBlue',
  'SlateGray',
  'Snow',
  'SpringGreen',
  'SteelBlue',
  'Tan',
  'Teal',
  'Thistle',
  'Tomato',
  'Turquoise',
  'Violet',
  'Wheat',
  'White',
  'WhiteSmoke',
  'Yellow',
  'YellowGreen',
  'APPLICATION',
  'BUSINESS',
  'IMPLEMENTATION',
  'MOTIVATION',
  'PHYSICAL',
  'STRATEGY',
  'TECHNOLOGY',
];

export const SKINPARAM_NAMES = [
  'monochrome',
  'shadowing',
  'backgroundColor',
  'defaultFontName',
  'defaultFontSize',
  'defaultFontColor',
  'handwritten',
  'roundCorner',
  'linetype',
  'ranksep',
  'nodesep',
  'padding',
  'dpi',
  'maxMessageSize',
  'responseMessageBelowArrow',
  'sequenceMessageAlign',
  'sequenceArrowThickness',
  'sequenceParticipant',
  'ParticipantPadding',
  'BoxPadding',
  'ArrowColor',
  'ArrowFontColor',
  'ArrowFontSize',
  'ClassBackgroundColor',
  'ClassBorderColor',
  'ClassFontColor',
  'ClassFontSize',
  'ClassAttributeIconSize',
  'classAttributeIconSize',
  'ParticipantBackgroundColor',
  'ParticipantBorderColor',
  'ParticipantFontColor',
  'ActorBackgroundColor',
  'ActorBorderColor',
  'LifeLineBorderColor',
  'LifeLineBackgroundColor',
  'NoteBackgroundColor',
  'NoteBorderColor',
  'NoteFontColor',
  'PackageBackgroundColor',
  'PackageBorderColor',
  'SequenceGroupBackgroundColor',
  'SequenceGroupBorderColor',
  'SequenceDividerBackgroundColor',
  'SequenceBoxBackgroundColor',
  'SequenceLifeLineBorderColor',
  'TitleFontSize',
  'TitleFontColor',
  'LegendBackgroundColor',
  'LegendBorderColor',
  'stereotypeFontSize',
  'groupInheritance',
  'packageStyle',
  'namespaceSeparator',
  'svgLinkTarget',
  'pathHoverColor',
  'style',
];

const KW = new Set(
  [
    ...SEQUENCE_KEYWORDS,
    ...CLASS_KEYWORDS,
    ...COMMON_KEYWORDS,
    'start',
    'stop',
    'if',
    'then',
    'endif',
    'while',
    'endwhile',
    'fork',
    'state',
    'component',
    'node',
    'usecase',
    'of',
    'over',
    'left',
    'right',
    'on',
    'link',
  ].flatMap((k) => k.split(' ')),
);
const ARROW =
  /^(?:[ox]?(?:<<|<\||<)?(?:-+|\.+|=+)(?:\[[^\]]*\])?(?:-+|\.+|=+)?(?:up|down|left|right|u|d|l|r)?(?:-*|\.*)(?:>>|\|>|>|\\\\|\\|\/\/|\/|[*ox#+^}{])?)(?=\s|$|[A-Za-z"\[])/;

interface State {
  block: boolean;
}

function token(stream: StringStream, state: State): string | null {
  if (state.block) {
    if (stream.skipTo("'/")) {
      stream.match("'/");
      state.block = false;
    } else stream.skipToEnd();
    return 'comment';
  }
  if (stream.sol() && stream.match(/^\s*\/'/)) {
    state.block = true;
    if (stream.skipTo("'/")) {
      stream.match("'/");
      state.block = false;
    } else stream.skipToEnd();
    return 'comment';
  }
  if (stream.sol() && stream.match(/^\s*'.*/)) return 'comment';
  if (stream.eatSpace()) return null;
  if (stream.sol() && stream.match(/^@(start|end)\w+/)) return 'meta';
  if (stream.match(/^!\w+/)) return 'processingInstruction';
  if (stream.match(/^%\w+/)) return 'processingInstruction';
  if (stream.match(/^"[^"]*"?/)) return 'string';
  if (stream.match(/^<<.*?>>/)) return 'typeName';
  if (stream.match(/^#(?:[0-9A-Fa-f]{3,8}|\w+)(?:\/#?\w+)?/)) return 'atom';
  if (stream.match(/^\[\[.*?\]\]/)) return 'link';
  if (stream.match(/^==.*==\s*$/)) return 'heading';
  if (stream.match(/^\{(?:static|abstract|classifier|field|method)\}/)) return 'keyword';
  if (stream.match(/^\d+(?:\.\d+)?/)) return 'number';
  const m = stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u, false) as RegExpMatchArray | null;
  if (m) {
    stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u);
    return KW.has(m[0]) ? 'keyword' : 'variableName';
  }
  if (stream.match(ARROW)) return 'operator';
  if (stream.match(/^:.*$/)) {
    return 'string.special';
  }
  stream.next();
  return null;
}

export const plantumlLanguage = StreamLanguage.define<State>({
  name: 'plantuml',
  startState: () => ({ block: false }),
  token,
  languageData: {
    commentTokens: { line: "'", block: { open: "/'", close: "'/" } },
    closeBrackets: { brackets: ['(', '[', '{', '"'] },
  },
  tokenTable: { 'string.special': t.special(t.string) },
});

export const plantumlHighlight = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--syn-keyword, #7c3aed)', fontWeight: '600' },
  { tag: t.comment, color: 'var(--syn-comment, #6b7280)', fontStyle: 'italic' },
  { tag: t.string, color: 'var(--syn-string, #047857)' },
  { tag: t.special(t.string), color: 'var(--syn-label, #b45309)' },
  { tag: t.operator, color: 'var(--syn-arrow, #dc2626)', fontWeight: '600' },
  { tag: t.meta, color: 'var(--syn-meta, #2563eb)', fontWeight: '700' },
  { tag: t.processingInstruction, color: 'var(--syn-pre, #0e7490)' },
  { tag: t.atom, color: 'var(--syn-color, #be185d)' },
  { tag: t.typeName, color: 'var(--syn-stereo, #4f46e5)' },
  { tag: t.number, color: 'var(--syn-number, #b45309)' },
  { tag: t.heading, color: 'var(--syn-meta, #2563eb)', fontWeight: '700' },
  { tag: t.link, color: 'var(--syn-link, #2563eb)', textDecoration: 'underline' },
]);

export interface PlantumlSupportOptions {
  type: () => 'sequence' | 'class' | 'other';
  /** Bereits deklarierte Bezeichner des aktuellen Diagramms (TX-03). */
  identifiers: () => string[];
  /** Fehler aus Parser und Renderer (TX-02). Zeilen 1-basiert. */
  diagnostics: () => { line: number; message: string; severity?: 'error' | 'warning' }[];
}

function completionSource(opts: PlantumlSupportOptions) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const line = ctx.state.doc.lineAt(ctx.pos);
    const before = line.text.slice(0, ctx.pos - line.from);
    // Farbnamen nach #
    const hash = /#(\w*)$/.exec(before);
    if (hash) {
      return {
        from: ctx.pos - hash[1].length,
        options: COLOR_NAMES.map((c): Completion => ({ label: c, type: 'constant', detail: 'Farbe' })),
        validFor: /^\w*$/,
      };
    }
    // skinparam <Name>
    const sp = /^\s*skinparam\s+(\w*)$/i.exec(before);
    if (sp) {
      return {
        from: ctx.pos - sp[1].length,
        options: SKINPARAM_NAMES.map((c): Completion => ({ label: c, type: 'property', detail: 'skinparam' })),
        validFor: /^\w*$/,
      };
    }
    const word = ctx.matchBefore(/[!@]?[\p{L}_][\p{L}\p{N}_]*$/u);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    const type = opts.type();
    const kws = new Set<string>([
      ...COMMON_KEYWORDS,
      ...(type === 'sequence'
        ? SEQUENCE_KEYWORDS
        : type === 'class'
          ? CLASS_KEYWORDS
          : [...SEQUENCE_KEYWORDS, ...CLASS_KEYWORDS]),
    ]);
    if (word.text.startsWith('!')) for (const p of PREPROCESSOR) kws.add(p);
    const options: Completion[] = [...kws].map((k) => ({ label: k, type: 'keyword', boost: 0 }));
    for (const id of opts.identifiers()) options.push({ label: id, type: 'variable', detail: 'Bezeichner', boost: 2 });
    return { from: word.from, options, validFor: /^[!@\p{L}\p{N}_]*$/u };
  };
}

export function plantumlSupport(opts: PlantumlSupportOptions): Extension[] {
  return [
    plantumlLanguage,
    syntaxHighlighting(plantumlHighlight),
    autocompletion({ override: [completionSource(opts)], activateOnTyping: true, icons: false }),
    linter(
      (view) => {
        const out: Diagnostic[] = [];
        for (const d of opts.diagnostics()) {
          if (d.line < 1 || d.line > view.state.doc.lines) continue;
          const l = view.state.doc.line(d.line);
          const from = l.from + (l.text.length - l.text.trimStart().length);
          out.push({ from, to: Math.max(from + 1, l.to), severity: d.severity ?? 'error', message: d.message });
        }
        return out;
      },
      { delay: 100 },
    ),
  ];
}
