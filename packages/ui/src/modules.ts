import type {
  BuiltModel,
  ClassModel,
  ClsClassifier,
  ClsContainer,
  ClsRelation,
  Element,
  SeqFragment,
  SeqLeaf,
  SequenceModel,
} from '@puml/core-model';
import { readDiagramProps, type Command } from '@puml/core-edit';
import type { DiagramTypeModule, MenuItem, PaletteGroup, PaletteItem, PropertyField } from './types';

// ------------------------------------------------------------------ Symbole (PlantUML-Optik)

const svg = (inner: string) =>
  `<svg viewBox="0 0 32 24" width="32" height="24" aria-hidden="true" fill="none" stroke="#181818" stroke-width="1.2">${inner}</svg>`;
const head = (x: number) => `<rect x="${x}" y="2" width="12" height="7" rx="1.5" fill="#E2E2F0"/>`;
const ICONS = {
  participant: svg(`${head(10)}<path d="M16 9v13" stroke-dasharray="2 2"/>`),
  actor: svg(`<circle cx="16" cy="5" r="3" fill="#E2E2F0"/><path d="M16 8v6M11 10h10M16 14l-4 6M16 14l4 6"/>`),
  boundary: svg(
    `<circle cx="18" cy="9" r="5" fill="#E2E2F0"/><path d="M8 4v10M8 9h5"/><path d="M18 14v8" stroke-dasharray="2 2"/>`,
  ),
  control: svg(
    `<circle cx="16" cy="9" r="5" fill="#E2E2F0"/><path d="M16 4l-2-2M16 4l-2 2"/><path d="M16 14v8" stroke-dasharray="2 2"/>`,
  ),
  entity: svg(
    `<circle cx="16" cy="9" r="5" fill="#E2E2F0"/><path d="M11 14h10"/><path d="M16 14v8" stroke-dasharray="2 2"/>`,
  ),
  database: svg(
    `<ellipse cx="16" cy="5" rx="6" ry="2.5" fill="#E2E2F0"/><path d="M10 5v9c0 1.5 2.7 2.5 6 2.5s6-1 6-2.5V5"/>`,
  ),
  collections: svg(
    `<rect x="12" y="1" width="12" height="7" fill="#E2E2F0"/><rect x="9" y="4" width="12" height="7" fill="#E2E2F0"/>`,
  ),
  queue: svg(`<path d="M9 4h12a3 3 0 010 7H9a3 3 0 010-7z" fill="#E2E2F0"/>`),
  msg: (dash: boolean, head2: string, back = false) =>
    svg(
      `<path d="M3 5v17M29 5v17" stroke-dasharray="2 2"/><path d="M3 13h26" ${dash ? 'stroke-dasharray="3 2"' : ''}/>${back ? `<path d="M3 13l5-3M3 13l5 3"/>` : ''}${head2}`,
    ),
  frag: (kw: string) =>
    svg(
      `<rect x="3" y="3" width="26" height="18"/><path d="M3 3h12v5l-3 2H3" fill="#EEE"/><text x="5" y="8" font-size="6" fill="#181818" stroke="none" font-family="sans-serif">${kw}</text>`,
    ),
  note: svg(`<path d="M6 3h14l4 4v14H6z" fill="#FEFFDD"/><path d="M20 3v4h4"/>`),
  divider: svg(`<path d="M2 12h28" stroke-dasharray="1 2"/><rect x="8" y="8" width="16" height="8" fill="#EEE"/>`),
  delay: svg(`<path d="M16 3v4M16 10v4M16 17v4" stroke-dasharray="1 2"/>`),
  space: svg(`<path d="M4 4v16M28 4v16" stroke-dasharray="2 2"/><path d="M16 6v12M13 9l3-3 3 3M13 15l3 3 3-3"/>`),
  cls: (c: string, fill: string) =>
    svg(
      `<rect x="5" y="2" width="22" height="20" rx="1.5" fill="#F1F1F1"/><circle cx="11" cy="7" r="3" fill="${fill}"/><text x="9.4" y="9" font-size="5" fill="#181818" stroke="none" font-family="monospace">${c}</text><path d="M5 12h22M5 17h22"/>`,
    ),
  pkg: svg(`<path d="M3 5h9l2 3h15v13H3z" fill="#fff"/>`),
  rel: (l: string, line: string, r: string) => svg(`<path d="M3 12h26" ${line}/>${l}${r}`),
};
const arrowHead = `<path d="M25 9l5 4-5 4" fill="#181818"/>`;

const item = (
  group: string,
  id: string,
  label: string,
  source: string,
  icon: string,
  action: PaletteItem['action'],
): PaletteItem => ({ id, group, label, source, icon, action });

// ------------------------------------------------------------------ Hilfsfunktionen

const THEMES = [
  '',
  'amiga',
  'aws-orange',
  'black-knight',
  'bluegray',
  'blueprint',
  'carbon-gray',
  'cerulean',
  'cerulean-outline',
  'cloudscape-design',
  'crt-amber',
  'crt-green',
  'cyborg',
  'hacker',
  'lightgray',
  'mars',
  'materia',
  'metal',
  'mimeograph',
  'minty',
  'plain',
  'reddress-darkblue',
  'reddress-lightblue',
  'sandstone',
  'silver',
  'sketchy',
  'sketchy-outline',
  'spacelab',
  'superhero',
  'toy',
  'united',
  'vibrant',
];

export const SEQ_ARROWS: { value: string; label: string }[] = [
  { value: '->', label: '->  synchron' },
  { value: '->>', label: '->>  asynchron' },
  { value: '-->', label: '-->  Antwort' },
  { value: '-->>', label: '-->>  Antwort asynchron' },
  { value: '<-', label: '<-  rückwärts' },
  { value: '<--', label: '<--  Antwort rückwärts' },
  { value: '<->', label: '<->  beidseitig' },
  { value: '->x', label: '->x  verloren' },
  { value: '-\\', label: '-\\  halbe Spitze oben' },
  { value: '-/', label: '-/  halbe Spitze unten' },
];

export const REL_PRESETS: { value: string; label: string; left: string; line: string; right: string }[] = [
  { value: '<|--', label: 'Vererbung <|--', left: '<|', line: '--', right: '' },
  { value: '<|..', label: 'Realisierung <|..', left: '<|', line: '..', right: '' },
  { value: '*--', label: 'Komposition *--', left: '*', line: '--', right: '' },
  { value: 'o--', label: 'Aggregation o--', left: 'o', line: '--', right: '' },
  { value: '--', label: 'Assoziation --', left: '', line: '--', right: '' },
  { value: '-->', label: 'Gerichtet -->', left: '', line: '--', right: '>' },
  { value: '..>', label: 'Abhängigkeit ..>', left: '', line: '..', right: '>' },
  { value: '..', label: 'Gestrichelt ..', left: '', line: '..', right: '' },
];

const seqCmd = (cmd: Extract<Command, { domain: 'sequence' }>['cmd']): Command => ({ domain: 'sequence', cmd });
const clsCmd = (cmd: Extract<Command, { domain: 'class' }>['cmd']): Command => ({ domain: 'class', cmd });
const diagCmd = (cmd: Extract<Command, { domain: 'diagram' }>['cmd']): Command => ({ domain: 'diagram', cmd });

function sharedValue<T>(vals: T[]): { value: T | undefined; mixed: boolean } {
  const first = vals[0];
  return { value: first, mixed: vals.some((v) => v !== first) };
}

function themeField(built: BuiltModel): PropertyField {
  const p = readDiagramProps(built);
  return {
    key: 'theme',
    label: 'prop.theme',
    type: 'select',
    value: p.theme ?? '',
    options: THEMES.map((v) => ({ value: v, label: v || '—' })),
    apply: (v) => diagCmd({ type: 'SetTheme', theme: String(v) }),
  };
}

function commonDiagramFields(built: BuiltModel): PropertyField[] {
  const p = readDiagramProps(built);
  return [
    {
      key: 'title',
      label: 'prop.title',
      type: 'text',
      value: p.title ?? '',
      apply: (v) => diagCmd({ type: 'SetTitle', text: String(v) }),
    },
    {
      key: 'header',
      label: 'prop.header',
      type: 'text',
      value: p.header ?? '',
      apply: (v) => diagCmd({ type: 'SetTextBlock', keyword: 'header', text: String(v) }),
    },
    {
      key: 'footer',
      label: 'prop.footer',
      type: 'text',
      value: p.footer ?? '',
      apply: (v) => diagCmd({ type: 'SetTextBlock', keyword: 'footer', text: String(v) }),
    },
    themeField(built),
    {
      key: 'monochrome',
      label: 'prop.monochrome',
      type: 'checkbox',
      value: p.skinparams.monochrome === 'true',
      apply: (v) => diagCmd({ type: 'SetSkinparam', name: 'monochrome', value: v ? 'true' : '' }),
    },
    {
      key: 'shadowing',
      label: 'prop.noShadow',
      type: 'checkbox',
      value: p.skinparams.shadowing === 'false',
      apply: (v) => diagCmd({ type: 'SetSkinparam', name: 'shadowing', value: v ? 'false' : '' }),
    },
    {
      key: 'font',
      label: 'prop.font',
      type: 'text',
      value: p.skinparams.defaultFontName ?? '',
      apply: (v) => diagCmd({ type: 'SetSkinparam', name: 'defaultFontName', value: String(v) }),
    },
  ];
}

// ------------------------------------------------------------------ Sequenzdiagramm

export const sequenceModule: DiagramTypeModule = {
  type: 'sequence',

  palette(): PaletteGroup[] {
    const P = (kw: string, icon: string) =>
      item('participants', `p-${kw}`, `pal.${kw}`, `${kw} Name`, icon, { kind: 'seq-participant', keyword: kw });
    const M = (id: string, arrow: string, label: string, icon: string) =>
      item('messages', id, label, `A ${arrow} B : text`, icon, { kind: 'seq-message', arrow });
    return [
      {
        id: 'participants',
        label: 'pal.g.participants',
        items: [
          P('participant', ICONS.participant),
          P('actor', ICONS.actor),
          P('boundary', ICONS.boundary),
          P('control', ICONS.control),
          P('entity', ICONS.entity),
          P('database', ICONS.database),
          P('collections', ICONS.collections),
          P('queue', ICONS.queue),
        ],
      },
      {
        id: 'messages',
        label: 'pal.g.messages',
        items: [
          M('m-sync', '->', 'pal.sync', ICONS.msg(false, arrowHead)),
          M('m-async', '->>', 'pal.async', ICONS.msg(false, `<path d="M24 9l6 4-6 4"/>`)),
          M('m-reply', '-->', 'pal.reply', ICONS.msg(true, arrowHead)),
          M('m-lost', '->x', 'pal.lost', ICONS.msg(false, `<path d="M24 10l5 6M29 10l-5 6"/>`)),
          M('m-both', '<->', 'pal.both', ICONS.msg(false, arrowHead, true)),
        ],
      },
      {
        id: 'fragments',
        label: 'pal.g.fragments',
        items: ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'group'].map((k) =>
          item('fragments', `f-${k}`, `pal.${k}`, `${k} Bedingung\n  …\nend`, ICONS.frag(k), {
            kind: 'seq-fragment',
            keyword: k,
          }),
        ),
      },
      {
        id: 'notes',
        label: 'pal.g.notes',
        items: [
          item('notes', 'n-right', 'pal.noteRight', 'note right of A : text', ICONS.note, {
            kind: 'seq-note',
            position: 'right',
          }),
          item('notes', 'n-left', 'pal.noteLeft', 'note left of A : text', ICONS.note, {
            kind: 'seq-note',
            position: 'left',
          }),
          item('notes', 'n-over', 'pal.noteOver', 'note over A, B : text', ICONS.note, {
            kind: 'seq-note',
            position: 'over',
          }),
        ],
      },
      {
        id: 'misc',
        label: 'pal.g.misc',
        items: [
          item('misc', 'divider', 'pal.divider', '== Abschnitt ==', ICONS.divider, { kind: 'seq-divider' }),
          item('misc', 'ref', 'pal.ref', 'ref over A, B : text', ICONS.note, { kind: 'seq-ref' }),
          item('misc', 'delay', 'pal.delay', '...', ICONS.delay, { kind: 'seq-simple', text: '...' }),
          item('misc', 'space', 'pal.space', '|||', ICONS.space, { kind: 'seq-simple', text: '|||' }),
        ],
      },
    ];
  },

  diagramFields(built) {
    const p = readDiagramProps(built);
    return [
      ...commonDiagramFields(built),
      {
        key: 'autonumber',
        label: 'prop.autonumber',
        type: 'checkbox',
        value: p.autonumber,
        apply: (v) => diagCmd({ type: 'SetAutonumber', enabled: !!v }),
      },
    ];
  },

  propertyFields(built, sel) {
    const m = built.model as SequenceModel;
    const els = sel.map((id) => m.byId.get(id)).filter((e): e is Element => !!e);
    if (els.length === 0) return [];
    const kind = els[0].kind;
    if (!els.every((e) => e.kind === kind)) return [];
    const fields: PropertyField[] = [];
    if (kind === 'participant') {
      const ps = els.filter((e): e is Extract<Element, { kind: 'participant' }> => e.kind === 'participant');
      const single = ps.length === 1 ? ps[0] : undefined;
      if (single) {
        fields.push({
          key: 'display',
          label: 'prop.displayName',
          type: 'text',
          value: single.display,
          apply: (v) => seqCmd({ type: 'RenameParticipant', name: single.name, newName: String(v), mode: 'display' }),
        });
        fields.push({
          key: 'id',
          label: 'prop.identifier',
          type: 'text',
          value: single.name,
          apply: (v) => seqCmd({ type: 'RenameParticipant', name: single.name, newName: String(v), mode: 'id' }),
        });
      }
      const kw = sharedValue(ps.map((p) => p.keyword));
      fields.push({
        key: 'keyword',
        label: 'prop.type',
        type: 'select',
        value: kw.value ?? 'participant',
        mixed: kw.mixed,
        options: ['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue'].map(
          (v) => ({ value: v, label: v }),
        ),
        apply: (v) => ps.map((p) => seqCmd({ type: 'SetParticipantProps', name: p.name, keyword: String(v) })),
      });
      const st = sharedValue(ps.map((p) => p.stereotype ?? ''));
      fields.push({
        key: 'stereotype',
        label: 'prop.stereotype',
        type: 'text',
        value: st.value ?? '',
        mixed: st.mixed,
        apply: (v) => ps.map((p) => seqCmd({ type: 'SetParticipantProps', name: p.name, stereotype: String(v) })),
      });
      const co = sharedValue(ps.map((p) => p.color ?? ''));
      fields.push({
        key: 'color',
        label: 'prop.color',
        type: 'color',
        value: co.value ?? '',
        mixed: co.mixed,
        apply: (v) => ps.map((p) => seqCmd({ type: 'SetParticipantProps', name: p.name, color: String(v) })),
      });
    } else if (kind === 'message') {
      const ms = els.filter((e): e is Extract<Element, { kind: 'message' }> => e.kind === 'message');
      const single = ms.length === 1 ? ms[0] : undefined;
      if (single) {
        fields.push({
          key: 'label',
          label: 'prop.label',
          type: 'text',
          value: single.label,
          apply: (v) => seqCmd({ type: 'SetLabel', id: single.id, label: String(v) }),
        });
        const names = m.participants.map((p) => ({ value: p.name, label: p.display }));
        fields.push({
          key: 'from',
          label: 'prop.from',
          type: 'select',
          value: single.from,
          options: names,
          apply: (v) => seqCmd({ type: 'SetMessageEnd', id: single.id, end: 'from', participant: String(v) }),
        });
        fields.push({
          key: 'to',
          label: 'prop.to',
          type: 'select',
          value: single.to,
          options: names,
          apply: (v) => seqCmd({ type: 'SetMessageEnd', id: single.id, end: 'to', participant: String(v) }),
        });
      }
      const ar = sharedValue(ms.map((x) => x.arrow));
      const opts = [...SEQ_ARROWS];
      if (ar.value && !opts.some((o) => o.value === ar.value)) opts.push({ value: ar.value, label: ar.value });
      fields.push({
        key: 'arrow',
        label: 'prop.arrow',
        type: 'select',
        value: ar.value ?? '->',
        mixed: ar.mixed,
        options: opts,
        apply: (v) => ms.map((x) => seqCmd({ type: 'SetArrow', id: x.id, arrow: String(v) })),
      });
      if (single) {
        const act = single.stmt.activation as string | undefined;
        fields.push({
          key: 'activation',
          label: 'prop.activation',
          type: 'select',
          value: act === '++' ? 'activate' : act === '--' ? 'deactivate' : 'none',
          options: [
            { value: 'none', label: '—' },
            { value: 'activate', label: 'activate' },
            { value: 'deactivate', label: 'deactivate' },
          ],
          apply: (v) => seqCmd({ type: 'SetActivation', id: single.id, mode: v as 'none' | 'activate' | 'deactivate' }),
        });
      }
    } else if (kind === 'fragment') {
      const f = els[0] as SeqFragment;
      if (els.length === 1) {
        fields.push({
          key: 'keyword',
          label: 'prop.type',
          type: 'select',
          value: f.keyword,
          options: ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'group'].map((v) => ({ value: v, label: v })),
          apply: (v) => seqCmd({ type: 'SetFragment', id: f.id, keyword: String(v) }),
        });
        f.branches.forEach((b, i) =>
          fields.push({
            key: `cond${i}`,
            label: i === 0 ? 'prop.condition' : `${b.keyword}`,
            type: 'text',
            value: b.cond,
            apply: (v) => seqCmd({ type: 'SetFragment', id: f.id, branch: i, cond: String(v) }),
          }),
        );
      }
    } else if (kind === 'note' || kind === 'divider' || kind === 'ref') {
      if (els.length === 1) {
        const e = els[0] as SeqLeaf;
        const text = (e.stmt.text as string | undefined) ?? '';
        const multi = !!e.stmt.multiline;
        if (!multi || e.kind !== 'divider') {
          const doc = built.doc;
          const val = multi
            ? doc.lines
                .slice(e.firstLine + 1, e.lastLine)
                .map((l) => l.text.trim())
                .join('\n')
            : text;
          fields.push({
            key: 'text',
            label: 'prop.text',
            type: 'textarea',
            value: val,
            apply: (v) => seqCmd({ type: 'SetText', id: e.id, text: String(v) }),
          });
        }
      }
    }
    return fields;
  },

  menu(built, sel) {
    const m = built.model as SequenceModel;
    const els = sel.map((id) => m.byId.get(id)).filter((e): e is Element => !!e);
    const out: MenuItem[] = [];
    if (els.length === 0) return [{ label: 'menu.paste', action: 'paste' }];
    const kinds = new Set(els.map((e) => e.kind));
    const one = els.length === 1 ? els[0] : undefined;
    if (
      one &&
      (one.kind === 'message' ||
        one.kind === 'participant' ||
        one.kind === 'note' ||
        one.kind === 'fragment' ||
        one.kind === 'divider')
    )
      out.push({ label: 'menu.rename', action: 'inline-edit' });
    if (one?.kind === 'message') {
      out.push({
        label: 'menu.addNote',
        action: 'cmd',
        arg: seqCmd({
          type: 'AddNote',
          pos: { container: msgContainer(m, one), index: msgIndex(one) + 1 },
          position: 'right',
          targets: [one.to || one.from],
          text: 'Notiz',
        }),
      });
      out.push({
        label: 'menu.activate',
        action: 'cmd',
        arg: seqCmd({ type: 'SetActivation', id: one.id, mode: one.stmt.activation ? 'none' : 'activate' }),
      });
    }
    if (one?.kind === 'participant') {
      for (const kw of ['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue']) {
        if (kw !== one.keyword)
          out.push({
            label: `menu.changeType|${kw}`,
            action: 'cmd',
            arg: seqCmd({ type: 'SetParticipantProps', name: one.name, keyword: kw }),
          });
      }
    }
    if (one?.kind === 'fragment') {
      out.push({ label: 'menu.unwrap', action: 'cmd', arg: seqCmd({ type: 'UnwrapFragment', id: one.id }) });
      out.push({
        label: 'menu.addElse',
        action: 'cmd',
        arg: seqCmd({
          type: 'AddBranch',
          pos: {
            container: { type: 'branch', fragId: one.id, branch: one.branches.length - 1 },
            index: one.branches[one.branches.length - 1].items.length,
          },
        }),
      });
    }
    const wrappable = [...kinds].every(
      (k) => k === 'message' || k === 'note' || k === 'fragment' || k === 'ref' || k === 'divider',
    );
    if (wrappable) {
      out.push({ label: '', action: '', separator: true });
      for (const kw of ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'group'])
        out.push({
          label: `menu.wrap|${kw}`,
          action: 'cmd',
          arg: seqCmd({ type: 'WrapInFragment', ids: sel, keyword: kw }),
        });
    }
    out.push({ label: '', action: '', separator: true });
    out.push({ label: 'menu.showInText', action: 'show-in-text' });
    out.push({ label: 'menu.copy', action: 'copy' });
    out.push({ label: 'menu.duplicate', action: 'duplicate' });
    out.push({ label: 'menu.delete', action: 'delete' });
    return out;
  },
};

function msgContainer(m: SequenceModel, msg: Extract<Element, { kind: 'message' }>) {
  const c = msg.parent;
  if (c.kind === 'root') return { type: 'root' as const };
  if (c.kind === 'box') return { type: 'box' as const, id: c.id };
  for (const e of m.flat)
    if (e.kind === 'fragment') {
      const i = e.branches.indexOf(c);
      if (i >= 0) return { type: 'branch' as const, fragId: e.id, branch: i };
    }
  return { type: 'root' as const };
}
const msgIndex = (msg: Extract<Element, { kind: 'message' }>) => msg.parent.items.indexOf(msg);

// ------------------------------------------------------------------ Klassendiagramm

function containerOptions(m: ClassModel) {
  const opts = [{ value: 'root', label: '—' }];
  for (const e of m.flat)
    if (e.kind === 'container' && e.stmt) opts.push({ value: e.id, label: e.qualified || e.name || e.keyword });
  return opts;
}

export const classModule: DiagramTypeModule = {
  type: 'class',

  palette(): PaletteGroup[] {
    const K = (kw: string, c: string, fill: string, label = `pal.${kw.replace(' ', '_')}`) =>
      item('classifiers', `k-${kw}`, label, `${kw} Name`, ICONS.cls(c, fill), { kind: 'cls-classifier', keyword: kw });
    const R = (id: string, label: string, arrow: string, l: string, line: string, r: string) =>
      item('relations', id, label, `A ${arrow} B`, ICONS.rel(l, line, r), { kind: 'cls-relation', arrow });
    return [
      {
        id: 'classifiers',
        label: 'pal.g.classifiers',
        items: [
          K('class', 'C', '#ADD1B2'),
          K('abstract class', 'A', '#A9DCDF', 'pal.abstract'),
          K('interface', 'I', '#B4A7E5'),
          K('enum', 'E', '#EB937F'),
          K('annotation', '@', '#E3664A'),
          K('entity', 'E', '#ADD1B2'),
          K('struct', 'S', '#ADD1B2'),
          K('record', 'R', '#ADD1B2'),
          K('exception', 'X', '#ADD1B2'),
          K('protocol', 'P', '#ADD1B2'),
        ],
      },
      {
        id: 'containers',
        label: 'pal.g.containers',
        items: [
          item('containers', 'c-package', 'pal.package', 'package Name {\n}', ICONS.pkg, {
            kind: 'cls-container',
            keyword: 'package',
          }),
          item('containers', 'c-namespace', 'pal.namespace', 'namespace Name {\n}', ICONS.pkg, {
            kind: 'cls-container',
            keyword: 'namespace',
          }),
        ],
      },
      {
        id: 'relations',
        label: 'pal.g.relations',
        items: [
          R('r-inherit', 'pal.inherit', '<|--', `<path d="M3 12l7-4v8z" fill="#fff"/>`, '', ''),
          R('r-realize', 'pal.realize', '<|..', `<path d="M3 12l7-4v8z" fill="#fff"/>`, 'stroke-dasharray="3 2"', ''),
          R('r-compose', 'pal.compose', '*--', `<path d="M3 12l4-3 4 3-4 3z" fill="#181818"/>`, '', ''),
          R('r-aggregate', 'pal.aggregate', 'o--', `<path d="M3 12l4-3 4 3-4 3z" fill="#fff"/>`, '', ''),
          R('r-assoc', 'pal.assoc', '--', '', '', ''),
          R('r-directed', 'pal.directed', '-->', '', '', arrowHead),
          R('r-depend', 'pal.depend', '..>', '', 'stroke-dasharray="3 2"', arrowHead),
        ],
      },
      {
        id: 'notes',
        label: 'pal.g.notes',
        items: [item('notes', 'cn', 'pal.note', 'note right of A : text', ICONS.note, { kind: 'cls-note' })],
      },
    ];
  },

  diagramFields(built) {
    const p = readDiagramProps(built);
    return [
      ...commonDiagramFields(built),
      {
        key: 'hideEmpty',
        label: 'prop.hideEmptyMembers',
        type: 'checkbox',
        value: p.hideEmptyMembers,
        apply: (v) => diagCmd({ type: 'SetHideEmptyMembers', enabled: !!v }),
      },
    ];
  },

  propertyFields(built, sel) {
    const m = built.model as ClassModel;
    const els = sel.map((id) => m.byId.get(id)).filter((e): e is Element => !!e);
    if (els.length === 0) return [];
    const kind = els[0].kind;
    if (!els.every((e) => e.kind === kind)) return [];
    const fields: PropertyField[] = [];
    if (kind === 'classifier') {
      const ks = els.filter((e): e is ClsClassifier => e.kind === 'classifier');
      const single = ks.length === 1 ? ks[0] : undefined;
      if (single) {
        fields.push({
          key: 'display',
          label: 'prop.displayName',
          type: 'text',
          value: single.display,
          apply: (v) => clsCmd({ type: 'Rename', id: single.id, newName: String(v), mode: 'display' }),
        });
        fields.push({
          key: 'id',
          label: 'prop.identifier',
          type: 'text',
          value: single.name,
          apply: (v) => clsCmd({ type: 'Rename', id: single.id, newName: String(v), mode: 'id' }),
        });
        fields.push({
          key: 'container',
          label: 'prop.container',
          type: 'select',
          value: single.parent.id === 'c:root' ? 'root' : single.parent.id,
          options: containerOptions(m),
          apply: (v) => clsCmd({ type: 'MoveClassifier', id: single.id, container: String(v) }),
        });
      }
      const kw = sharedValue(ks.map((k) => k.keyword));
      const kwOpts = [
        'class',
        'abstract class',
        'interface',
        'enum',
        'annotation',
        'entity',
        'struct',
        'record',
        'exception',
        'protocol',
      ].map((v) => ({ value: v, label: v }));
      fields.push({
        key: 'keyword',
        label: 'prop.type',
        type: 'select',
        value: kw.value ?? 'class',
        mixed: kw.mixed,
        options: kwOpts,
        apply: (v) =>
          ks.filter((k) => k.stmt).map((k) => clsCmd({ type: 'ChangeKeyword', id: k.id, keyword: String(v) })),
      });
      const st = sharedValue(ks.map((k) => k.stereotype ?? ''));
      fields.push({
        key: 'stereotype',
        label: 'prop.stereotype',
        type: 'text',
        value: st.value ?? '',
        mixed: st.mixed,
        apply: (v) => ks.map((k) => clsCmd({ type: 'SetClassifierProps', id: k.id, stereotype: String(v) })),
      });
      const co = sharedValue(ks.map((k) => (k.stmt?.color as string | undefined) ?? ''));
      fields.push({
        key: 'color',
        label: 'prop.color',
        type: 'color',
        value: co.value ?? '',
        mixed: co.mixed,
        apply: (v) => ks.map((k) => clsCmd({ type: 'SetClassifierProps', id: k.id, color: String(v) })),
      });
      // CL-10: Mitglieder dieser Klasse ausblenden (`hide Klasse members`)
      const hiddenFlags = ks.map((k) => {
        const names = [k.name.toLowerCase(), k.qualified.toLowerCase()];
        return built.doc.lines.some((l) => {
          const mm = /^\s*hide\s+("[^"]+"|\S+)\s+members\s*$/i.exec(l.text);
          return !!mm && names.includes(mm[1].replace(/^"|"$/g, '').toLowerCase());
        });
      });
      const hid = sharedValue(hiddenFlags);
      fields.push({
        key: 'hideMembers',
        label: 'prop.hideMembers',
        type: 'checkbox',
        value: hid.value ?? false,
        mixed: hid.mixed,
        apply: (v) => ks.map((k) => clsCmd({ type: 'SetMembersHidden', id: k.id, hidden: !!v })),
      });
    } else if (kind === 'relation') {
      const rs = els.filter((e): e is ClsRelation => e.kind === 'relation');
      const single = rs.length === 1 ? rs[0] : undefined;
      const cur = (r: ClsRelation) =>
        `${(r.stmt.left as string) ?? ''}${(r.stmt.lineText as string).replace(/[^-.=]/g, '').slice(0, 2)}${(r.stmt.right as string) ?? ''}`;
      const ar = sharedValue(rs.map(cur));
      const opts = REL_PRESETS.map((p) => ({ value: p.value, label: p.label }));
      if (ar.value && !opts.some((o) => o.value === ar.value)) opts.push({ value: ar.value, label: ar.value });
      fields.push({
        key: 'kind',
        label: 'prop.relationType',
        type: 'select',
        value: ar.value ?? '--',
        mixed: ar.mixed,
        options: opts,
        apply: (v) => {
          const p = REL_PRESETS.find((x) => x.value === v);
          return p
            ? rs.map((r) =>
                clsCmd({ type: 'SetRelation', id: r.id, left: p.left, line: keepDirection(r, p.line), right: p.right }),
              )
            : [];
        },
      });
      if (single) {
        fields.push({
          key: 'label',
          label: 'prop.label',
          type: 'text',
          value: (single.stmt.label as string) ?? '',
          apply: (v) => clsCmd({ type: 'SetRelation', id: single.id, label: String(v) }),
        });
        fields.push({
          key: 'mult1',
          label: 'prop.mult1',
          type: 'text',
          value: ((single.stmt.mult1 as string) ?? '').replace(/"/g, ''),
          apply: (v) => clsCmd({ type: 'SetRelation', id: single.id, mult1: String(v) }),
        });
        fields.push({
          key: 'mult2',
          label: 'prop.mult2',
          type: 'text',
          value: ((single.stmt.mult2 as string) ?? '').replace(/"/g, ''),
          apply: (v) => clsCmd({ type: 'SetRelation', id: single.id, mult2: String(v) }),
        });
        const dir =
          /(up|down|left|right|u|d|l|r)/.exec((single.stmt.lineText as string).replace(/\[[^\]]*\]/g, ''))?.[1] ?? '';
        const full = { u: 'up', d: 'down', l: 'left', r: 'right' } as Record<string, string>;
        fields.push({
          key: 'direction',
          label: 'prop.direction',
          type: 'select',
          value: full[dir] ?? dir,
          options: [
            { value: '', label: '—' },
            { value: 'up', label: '↑ up' },
            { value: 'down', label: '↓ down' },
            { value: 'left', label: '← left' },
            { value: 'right', label: '→ right' },
          ],
          apply: (v) =>
            clsCmd({ type: 'SetRelation', id: single.id, direction: v as 'up' | 'down' | 'left' | 'right' | '' }),
        });
        fields.push({
          key: 'hidden',
          label: 'prop.hidden',
          type: 'checkbox',
          value: /hidden/.test(single.stmt.lineText as string),
          apply: (v) => clsCmd({ type: 'SetRelation', id: single.id, hidden: !!v }),
        });
      }
    } else if (kind === 'container') {
      const c = els[0] as ClsContainer;
      if (els.length === 1 && c.stmt) {
        fields.push({
          key: 'name',
          label: 'prop.name',
          type: 'text',
          value: c.name,
          apply: (v) => clsCmd({ type: 'Rename', id: c.id, newName: String(v), mode: 'id' }),
        });
        fields.push({
          key: 'keyword',
          label: 'prop.type',
          type: 'select',
          value: c.keyword,
          options: ['package', 'namespace', 'rectangle', 'folder', 'frame', 'together'].map((v) => ({
            value: v,
            label: v,
          })),
          apply: (v) => clsCmd({ type: 'ChangeKeyword', id: c.id, keyword: String(v) }),
        });
      }
    } else if (kind === 'cnote') {
      const n = els[0];
      if (els.length === 1 && 'stmt' in n && !(n.stmt.multiline as boolean))
        fields.push({
          key: 'text',
          label: 'prop.text',
          type: 'textarea',
          value: (n.stmt.text as string) ?? '',
          apply: (v) => clsCmd({ type: 'SetText', id: n.id, text: String(v) }),
        });
    }
    return fields;
  },

  menu(built, sel) {
    const m = built.model as ClassModel;
    const els = sel.map((id) => m.byId.get(id)).filter((e): e is Element => !!e);
    if (els.length === 0) return [{ label: 'menu.paste', action: 'paste' }];
    const one = els.length === 1 ? els[0] : undefined;
    const out: MenuItem[] = [];
    if (one && (one.kind === 'classifier' || one.kind === 'container' || one.kind === 'relation'))
      out.push({ label: 'menu.rename', action: 'inline-edit' });
    if (one?.kind === 'classifier') {
      out.push({ label: 'menu.addMember', action: 'add-member' });
      out.push({
        label: 'menu.addNote',
        action: 'cmd',
        arg: clsCmd({ type: 'AddNote', target: one.name, text: 'Notiz' }),
      });
      for (const kw of ['class', 'abstract class', 'interface', 'enum', 'annotation', 'entity']) {
        if (kw !== one.keyword && one.stmt)
          out.push({
            label: `menu.changeType|${kw}`,
            action: 'cmd',
            arg: clsCmd({ type: 'ChangeKeyword', id: one.id, keyword: kw }),
          });
      }
      if (one.stmt) {
        out.push({ label: '', action: '', separator: true });
        for (const o of containerOptions(m)) {
          if (o.value !== (one.parent.id === 'c:root' ? 'root' : one.parent.id))
            out.push({
              label: `menu.moveTo|${o.label}`,
              action: 'cmd',
              arg: clsCmd({ type: 'MoveClassifier', id: one.id, container: o.value }),
            });
        }
        out.push({ label: '', action: '', separator: true });
        for (const [side, key] of [
          ['above', 'menu.placeAbove'],
          ['below', 'menu.placeBelow'],
          ['left', 'menu.placeLeft'],
          ['right', 'menu.placeRight'],
        ] as const) {
          for (const other of m.classifiers.filter((c) => c !== one).slice(0, 12)) {
            out.push({
              label: `${key}|${other.name}`,
              action: 'cmd',
              arg: clsCmd({ type: 'PlaceRelative', id: one.id, relativeTo: other.id, side }),
            });
          }
        }
      }
    }
    out.push({ label: '', action: '', separator: true });
    out.push({ label: 'menu.showInText', action: 'show-in-text' });
    out.push({ label: 'menu.copy', action: 'copy' });
    out.push({ label: 'menu.duplicate', action: 'duplicate' });
    out.push({ label: 'menu.delete', action: 'delete' });
    return out;
  },
};

/** Beim Wechsel der Beziehungsart eine vorhandene Richtung/Hidden-Angabe beibehalten. */
function keepDirection(r: ClsRelation, line: string): string {
  const cur = r.stmt.lineText as string;
  const dir = /(\[[^\]]*\]|up|down|left|right|u|d|l|r)/.exec(cur)?.[1];
  if (!dir) return line;
  const ch = line[0];
  return `${ch}${dir}${ch}`;
}

export const MODULES: Record<'sequence' | 'class', DiagramTypeModule> = {
  sequence: sequenceModule,
  class: classModule,
};
