import fs from 'node:fs';
import path from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildModel, type BuiltModel, type ClassModel, type SeqContainer, type SequenceModel } from '@puml/core-model';
import { parseDocument } from '@puml/core-parser';
import { DocumentStore, executeCommand, type Command, type ContainerRef, type InsertPos } from '@puml/core-edit';

const corpus = path.resolve(__dirname, '../corpus');
const load = (dir: string) =>
  fs
    .readdirSync(path.join(corpus, dir))
    .sort()
    .map((f) => fs.readFileSync(path.join(corpus, dir, f), 'utf8'));
const seqFiles = load('sequence');
const classFiles = load('class');

type Pick = <T>(a: T[]) => T;

function seqContainers(m: SequenceModel): { ref: ContainerRef; c: SeqContainer }[] {
  const out: { ref: ContainerRef; c: SeqContainer }[] = [{ ref: { type: 'root' }, c: m.root }];
  for (const e of m.flat) {
    if (e.kind === 'fragment')
      e.branches.forEach((b, i) => out.push({ ref: { type: 'branch', fragId: e.id, branch: i }, c: b }));
    if (e.kind === 'box') out.push({ ref: { type: 'box', id: e.id }, c: e });
  }
  return out;
}

function seqCandidates(b: BuiltModel, pick: Pick, n: () => number): Command[] {
  const m = b.model as SequenceModel;
  const S = (cmd: Extract<Command, { domain: 'sequence' }>['cmd']): Command => ({ domain: 'sequence', cmd });
  const conts = seqContainers(m);
  const pos = (): InsertPos => {
    const c = pick(conts);
    return { container: c.ref, index: n() % (c.c.items.length + 1) };
  };
  const items = m.flat.filter((e) => e.kind !== 'participant');
  const msgs = m.flat.filter((e) => e.kind === 'message');
  const frags = m.flat.filter((e) => e.kind === 'fragment');
  const names = m.participants.map((p) => p.name);
  const out: Command[] = [];
  out.push(
    S({
      type: 'AddParticipant',
      keyword: pick(['participant', 'actor', 'database', 'queue']),
      index: n() % (names.length + 1),
    }),
  );
  if (names.length) {
    const nm = () => pick(names);
    out.push(S({ type: 'MoveParticipant', name: nm(), toIndex: n() % names.length }));
    out.push(
      S({
        type: 'AddMessage',
        from: nm(),
        to: nm(),
        label: pick(['x', 'a b', '']),
        arrow: pick(['->', '-->', '->>']),
        pos: pos(),
      }),
    );
    out.push(S({ type: 'AddNote', pos: pos(), position: pick(['left', 'right', 'over']), targets: [nm()], text: 'n' }));
    out.push(
      S({
        type: 'RenameParticipant',
        name: nm(),
        newName: pick(['Neu', 'Zwei Wörter', 'X' + (n() % 5)]),
        mode: pick(['id', 'display']),
      }),
    );
    out.push(
      S({
        type: 'SetParticipantProps',
        name: nm(),
        keyword: pick(['actor', 'participant']),
        color: pick(['#red', '']),
        stereotype: pick(['s', '']),
      }),
    );
    out.push(S({ type: 'Delete', ids: [`p:${nm()}`] }));
  }
  if (items.length) {
    const it = () => pick(items);
    out.push(S({ type: 'MoveItems', ids: [it().id], pos: pos() }));
    out.push(S({ type: 'Delete', ids: [it().id] }));
    out.push(
      S({ type: 'WrapInFragment', ids: [it().id], keyword: pick(['alt', 'loop', 'opt']), cond: pick(['c', '']) }),
    );
    out.push(S({ type: 'AddDivider', pos: pos() }));
  }
  if (msgs.length) {
    const mg = () => pick(msgs);
    out.push(S({ type: 'SetArrow', id: mg().id, arrow: pick(['->', '-->', '->>', '-[#red]>', '<->']) }));
    out.push(S({ type: 'SetLabel', id: mg().id, label: pick(['neu', '', 'zwei\nzeilen']) }));
    out.push(S({ type: 'SetActivation', id: mg().id, mode: pick(['activate', 'deactivate', 'none']) }));
    if (names.length)
      out.push(S({ type: 'SetMessageEnd', id: mg().id, end: pick(['from', 'to']), participant: pick(names) }));
    const a = mg();
    out.push(S({ type: 'WrapInFragment', ids: [a.id], keyword: 'group', cond: 'g' }));
  }
  if (frags.length) {
    const f = () => pick(frags);
    out.push(S({ type: 'UnwrapFragment', id: f().id }));
    out.push(S({ type: 'SetFragment', id: f().id, cond: pick(['neu', '']) }));
    const f1 = f();
    if (f1.kind === 'fragment')
      out.push(
        S({
          type: 'AddBranch',
          pos: {
            container: { type: 'branch', fragId: f1.id, branch: 0 },
            index: n() % (f1.branches[0].items.length + 1),
          },
        }),
      );
  }
  out.push({
    domain: 'diagram',
    cmd: pick([
      { type: 'SetTitle', text: 'T' },
      { type: 'SetAutonumber', enabled: true },
      { type: 'SetAutonumber', enabled: false },
      { type: 'SetTheme', theme: 'cerulean' },
    ] as never),
  });
  return out;
}

function classCandidates(b: BuiltModel, pick: Pick, n: () => number): Command[] {
  const m = b.model as ClassModel;
  const C = (cmd: Extract<Command, { domain: 'class' }>['cmd']): Command => ({ domain: 'class', cmd });
  const conts = ['root', ...m.flat.filter((e) => e.kind === 'container').map((e) => e.id)];
  const cls = m.classifiers;
  const out: Command[] = [];
  out.push(
    C({
      type: 'AddClassifier',
      keyword: pick(['class', 'interface', 'enum', 'abstract class']),
      container: pick(conts),
    }),
  );
  out.push(C({ type: 'AddContainer', keyword: pick(['package', 'namespace']), container: pick(conts) }));
  if (cls.length) {
    const k = () => pick(cls);
    out.push(C({ type: 'MoveClassifier', id: k().id, container: pick(conts) }));
    out.push(C({ type: 'AddMember', classId: k().id, text: pick(['+x : int', '-y()', '{static} z']) }));
    const withMembers = cls.filter(
      (c) => c.members.length > 0 && c.stmt && c.members.every((x) => x.line >= (c.stmt!.firstLine as number)),
    );
    if (withMembers.length) {
      const c = pick(withMembers);
      const mem = pick(c.members);
      out.push(C({ type: 'EditMember', classId: c.id, line: mem.line, text: '+edited : String' }));
      out.push(C({ type: 'DeleteMember', classId: c.id, line: mem.line }));
      out.push(
        C({ type: 'MoveMember', classId: c.id, line: mem.line, toClassId: k().id, index: pick([undefined, 0, 1]) }),
      );
    }
    out.push(
      C({
        type: 'AddRelation',
        from: k().name,
        to: k().name,
        arrow: pick(['-->', '<|--', '*--', '..>']),
        label: pick(['', 'l']),
      }),
    );
    out.push(C({ type: 'ChangeKeyword', id: k().id, keyword: pick(['interface', 'class', 'enum']) }));
    out.push(
      C({
        type: 'Rename',
        id: k().id,
        newName: pick(['Neu' + (n() % 4), 'Zwei Wörter']),
        mode: pick(['id', 'display']),
      }),
    );
    out.push(C({ type: 'SetClassifierProps', id: k().id, stereotype: pick(['S', '']), color: pick(['#red', '']) }));
    out.push(
      C({ type: 'AddNote', target: pick([undefined, k().name]), text: 'nn', position: pick(['left', 'right']) }),
    );
    out.push(
      C({ type: 'PlaceRelative', id: k().id, relativeTo: k().id, side: pick(['above', 'below', 'left', 'right']) }),
    );
    out.push(C({ type: 'Delete', ids: [k().id] }));
  }
  if (m.relations.length) {
    const r = () => pick(m.relations);
    out.push(
      C({
        type: 'SetRelation',
        id: r().id,
        left: pick(['*', '<|', '', 'o']),
        line: pick(['--', '..']),
        right: pick(['', '>', '|>']),
        label: pick(['x', '']),
        mult1: pick(['1', '']),
        mult2: pick(['*', '']),
      }),
    );
    out.push(
      C({
        type: 'SetRelation',
        id: r().id,
        direction: pick(['up', 'down', 'left', 'right', '']),
        hidden: pick([true, false, undefined]),
      }),
    );
    if (cls.length)
      out.push(C({ type: 'ReconnectRelation', id: r().id, end: pick(['from', 'to']), target: pick(cls).name }));
    out.push(C({ type: 'Delete', ids: [r().id] }));
  }
  return out;
}

const RUNS = Number(process.env.PBT_RUNS ?? 10000);

describe('Property-based: Edit-Operationen (10.1)', () => {
  it(`${RUNS} Iterationen: Text bleibt parsebar, opake Blöcke unverändert, Undo stellt den Ausgangstext exakt her`, () => {
    let applied = 0;
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.nat(1000),
        fc.array(fc.nat(1_000_000), { minLength: 1, maxLength: 6 }),
        (isSeq, fileIdx, choices) => {
          const files = isSeq ? seqFiles : classFiles;
          const original = files[fileIdx % files.length];
          const store = new DocumentStore(original);
          let ci = 0;
          const n = () => choices[ci++ % choices.length] + ci * 7;
          const pick: Pick = (a) => a[n() % a.length];
          for (let step = 0; step < choices.length; step++) {
            const before = buildModel(parseDocument(store.getText()), 0);
            const cands = isSeq ? seqCandidates(before, pick, n) : classCandidates(before, pick, n);
            const cmd = pick(cands);
            const r = executeCommand(store.getText(), 0, cmd);
            // Selbstschutz (SY-19) darf nie auslösen: das wäre ein Bug der Edit Engine
            expect(r.rolledBack, `${JSON.stringify(cmd)} auf\n${store.getText()}\n→ ${r.error}`).toBeFalsy();
            if (r.ok && r.edits.length) {
              store.transact(r.edits, { source: 'graphic' });
              applied++;
            }
          }
          const finalText = store.getText();
          let guard = 0;
          while (store.undo() && guard++ < 100);
          expect(store.getText()).toBe(original);
          while (store.redo() && guard++ < 200);
          expect(store.getText()).toBe(finalText);
        },
      ),
      {
        numRuns: RUNS,
        interruptAfterTimeLimit: 280_000,
        ...(process.env.PBT_SEED ? { seed: Number(process.env.PBT_SEED), path: process.env.PBT_PATH } : {}),
      },
    );
    expect(applied).toBeGreaterThan(RUNS / 2);
  }, 300_000);
});
