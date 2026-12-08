// Erzeugt den Testkorpus unter test/corpus (deterministisch, Seed-basiert).
// Enthält bewusst „unordentlichen“ Code: Tabs, CRLF, BOM, Kommentare an ungewöhnlichen Stellen,
// Präprozessor/Makros/Includes, Unicode-Namen, lange Zeilen, mehrere Diagramme, Syntaxfehler.
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('test/corpus');
fs.rmSync(out, { recursive: true, force: true });
for (const d of ['sequence', 'class', 'other', 'edge']) fs.mkdirSync(path.join(out, d), { recursive: true });

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const make = (seed) => {
  const r = rng(seed);
  const int = (n) => Math.floor(r() * n);
  const pick = (a) => a[int(a.length)];
  const chance = (p) => r() < p;
  return { r, int, pick, chance };
};

const NAMES = [
  'Alice',
  'Bob',
  'Carol',
  'Dave',
  'Erin',
  'Frank',
  'Gateway',
  'Auth',
  'DB',
  'Cache',
  'Queue',
  'UI',
  'Müller',
  'Straße',
  '客户',
  'Ñandú',
  'Order_Service',
  'api2',
  'Worker',
];
const LABELS = [
  'hello',
  'prüfen',
  'get data',
  'Anfrage senden',
  'ok',
  'fail',
  'retry (3x)',
  'POST /orders',
  'x',
  'a very long label that goes on and on and on to test long line handling in the parser ' + 'x'.repeat(120),
  '日本語',
  'with: colon',
  "it's fine",
];
const COMMENTS = [
  "' ein Kommentar",
  "'Kommentar ohne Leerzeichen",
  "/' Blockkommentar '/",
  "/'\n mehrzeiliger\n Blockkommentar\n'/",
];
const SEQ_ARROWS = [
  '->',
  '->>',
  '-->',
  '-->>',
  '<-',
  '<--',
  '->x',
  '-\\',
  '-/',
  '<->',
  '-[#red]>',
  '-[#blue,dashed]>',
  'o->',
  '->o',
  '-[hidden]>',
];
const FRAGS = ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'group'];

function style(g) {
  const kind = g.pick(['spaces2', 'spaces4', 'tabs', 'spaces2', 'none']);
  return {
    unit: kind === 'tabs' ? '\t' : kind === 'spaces4' ? '    ' : kind === 'none' ? '' : '  ',
    nospace: g.chance(0.2),
    crlf: g.chance(0.2),
    bom: g.chance(0.05),
  };
}
function finish(st, lines) {
  let t = lines.join(st.crlf ? '\r\n' : '\n') + (st.crlf ? '\r\n' : '\n');
  if (st.bom) t = '\uFEFF' + t;
  return t;
}

function genSequence(seed) {
  const g = make(seed);
  const st = style(g);
  const lines = ['@startuml'];
  const names = [];
  const np = 2 + g.int(4);
  while (names.length < np) {
    const n = g.pick(NAMES);
    if (!names.includes(n)) names.push(n);
  }
  if (g.chance(0.3)) lines.push('title ' + g.pick(LABELS).slice(0, 40));
  if (g.chance(0.2)) lines.push('skinparam monochrome ' + g.pick(['true', 'false']));
  if (g.chance(0.15)) lines.push('autonumber');
  if (g.chance(0.1)) lines.push('!include <C4/C4_Container>');
  if (g.chance(0.1)) lines.push('!define DEBUG 1');
  if (g.chance(0.05)) lines.push('!procedure helper($x)', st.unit + 'A -> B : $x', '!endprocedure');
  if (g.chance(0.1)) lines.push('!theme cerulean');
  if (g.chance(0.15)) lines.push(g.pick(COMMENTS));
  const aliased = {};
  const declared = new Set();
  for (const n of names) {
    if (g.chance(0.6)) {
      declared.add(n);
      const kw = g.pick(['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue']);
      let l;
      if (g.chance(0.3)) {
        const id = 'P' + g.int(99) + n.replace(/\W/g, '').slice(0, 3);
        aliased[n] = id;
        l = `${kw} "${n} ${g.pick(['Service', 'Gateway', 'System'])}" as ${id}`;
      } else l = `${kw} ${/^[\w]+$/.test(n) ? n : '"' + n + '"'}`;
      if (g.chance(0.15)) l += ' <<svc>>';
      if (g.chance(0.15)) l += ' #' + g.pick(['red', 'LightBlue', 'FFAA00']);
      if (g.chance(0.1)) l += ' order ' + (10 + g.int(50));
      lines.push(l);
    }
  }
  const nm = (n) => aliased[n] ?? (/^[\w]+$/.test(n) ? n : '"' + n + '"');
  const body = (depth, count) => {
    const ind = st.unit.repeat(depth);
    for (let i = 0; i < count; i++) {
      const roll = g.r();
      if (roll < 0.62) {
        const a = g.pick(names);
        const b = g.pick(names);
        const arrow = g.pick(SEQ_ARROWS);
        const sp = st.nospace ? '' : ' ';
        let l = `${ind}${nm(a)}${sp}${arrow}${sp}${nm(b)}`;
        if (g.chance(0.15)) l += g.pick([' ++', ' --', '++']);
        if (g.chance(0.85)) l += (st.nospace ? ':' : ' : ') + g.pick(LABELS);
        lines.push(l);
      } else if (roll < 0.74 && depth < 3) {
        const f = g.pick(FRAGS);
        lines.push(`${ind}${f}${g.chance(0.8) ? ' ' + g.pick(['ok', 'x > 3', 'Bedingung', '3x', 'cache hit']) : ''}`);
        body(depth + 1, 1 + g.int(3));
        if ((f === 'alt' || f === 'par') && g.chance(0.7)) {
          lines.push(`${ind}${f === 'par' ? 'and' : 'else'}${g.chance(0.7) ? ' fail' : ''}`);
          body(depth + 1, 1 + g.int(2));
        }
        lines.push(`${ind}end`);
      } else if (roll < 0.8) {
        lines.push(`${ind}note ${g.pick(['left of', 'right of'])} ${nm(g.pick(names))} : ${g.pick(LABELS)}`);
      } else if (roll < 0.83) {
        lines.push(
          `${ind}note over ${nm(names[0])}, ${nm(names[1])}`,
          `${ind}${st.unit}Zeile 1`,
          `${ind}${st.unit}Zeile 2`,
          `${ind}end note`,
        );
      } else if (roll < 0.86) lines.push(`${ind}activate ${nm(g.pick(names))}`);
      else if (roll < 0.88) lines.push(`${ind}deactivate ${nm(g.pick(names))}`);
      else if (roll < 0.9) lines.push(`${ind}== Abschnitt ${g.int(9)} ==`);
      else if (roll < 0.92) lines.push(`${ind}...`, `${ind}|||`);
      else if (roll < 0.94) lines.push(`${ind}ref over ${nm(names[0])}, ${nm(names[1])} : siehe Diagramm`);
      else if (roll < 0.97) lines.push(ind + g.pick(COMMENTS));
      else if (roll < 0.985) lines.push('');
      else lines.push(`${ind}%call_user_func("x")`);
    }
  };
  body(0, 4 + g.int(14));
  lines.push('@enduml');
  return finish(st, lines);
}

const MEMBERS = [
  '+name : String',
  '-id : int',
  '#count : long',
  '~pkg : Object',
  '+getName() : String',
  '+setName(name : String)',
  '{static} +INSTANCE : Foo',
  '{abstract} +run()',
  'plain',
  '+ größe : Zahl',
  '--',
  '..',
  '== Titel ==',
  '__ Titel __',
  "' kommentar",
];
const CLS_KW = [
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
];
const REL = [
  '<|--',
  '*--',
  'o--',
  '-->',
  '..>',
  '..|>',
  '--|>',
  '--',
  '<-->',
  '-up->',
  '-left-',
  '-[hidden]-',
  '#--',
  '+--',
  'x--',
  '--*',
  '--o',
  '<|..',
];

function genClass(seed) {
  const g = make(seed);
  const st = style(g);
  const lines = ['@startuml'];
  if (g.chance(0.3)) lines.push('title ' + g.pick(LABELS).slice(0, 30));
  if (g.chance(0.2)) lines.push('hide empty members');
  if (g.chance(0.15)) lines.push('skinparam classAttributeIconSize 0');
  if (g.chance(0.1)) lines.push('left to right direction');
  if (g.chance(0.1)) lines.push('!include common.iuml');
  if (g.chance(0.08)) lines.push('!define ENTITY class');
  if (g.chance(0.15)) lines.push(g.pick(COMMENTS));
  const classes = [];
  const emitClass = (depth) => {
    const ind = st.unit.repeat(depth);
    const kw = g.pick(CLS_KW);
    const base = g.pick([
      'Order',
      'Customer',
      'Kunde',
      'Produkt',
      'Service',
      'Repo',
      'Käse',
      'Item',
      'Node',
      'Logger',
      'Config',
      'Handler',
    ]);
    let name = base + g.int(50);
    classes.push(name);
    let head = `${ind}${kw} ${g.chance(0.1) ? '"' + name + ' Long" as ' + name : name}`;
    if (g.chance(0.1)) head += '<T>';
    if (g.chance(0.15)) head += ' <<Entity>>';
    if (g.chance(0.1)) head += ' #lightblue';
    if (g.chance(0.55)) {
      lines.push(head + ' {');
      const n = g.int(5);
      for (let i = 0; i < n; i++) lines.push(ind + st.unit + g.pick(MEMBERS));
      lines.push(ind + '}');
    } else lines.push(head);
  };
  const container = (depth) => {
    const ind = st.unit.repeat(depth);
    const kw = g.pick(['package', 'namespace', 'package', 'together', 'rectangle', 'folder']);
    lines.push(
      `${ind}${kw} ${kw === 'together' ? '' : g.pick(['model', 'util', 'api', 'domain', 'ui']) + g.int(9) + ' '}{`.replace(
        '  ',
        ' ',
      ),
    );
    const n = 1 + g.int(3);
    for (let i = 0; i < n; i++) {
      if (depth < 2 && g.chance(0.2)) container(depth + 1);
      else emitClass(depth + 1);
    }
    lines.push(`${ind}}`);
  };
  const n = 3 + g.int(8);
  for (let i = 0; i < n; i++) {
    if (g.chance(0.25)) container(0);
    else emitClass(0);
  }
  const rels = 2 + g.int(8);
  const sp = st.nospace ? '' : ' ';
  for (let i = 0; i < rels; i++) {
    const a = g.pick(classes);
    const b = g.pick(classes);
    let l = a;
    if (g.chance(0.2)) l += ' "1"';
    l += `${sp}${g.pick(REL)}${sp}`;
    if (g.chance(0.2)) l += '"*" ';
    l += b;
    if (g.chance(0.5)) l += ' : ' + g.pick(['has', 'uses', 'besitzt', 'creates']);
    lines.push(l);
    if (g.chance(0.05)) lines.push(g.pick(COMMENTS));
  }
  if (g.chance(0.3)) lines.push(`note right of ${g.pick(classes)} : ${g.pick(LABELS).slice(0, 40)}`);
  if (g.chance(0.1)) lines.push('note as N1', st.unit + 'text', 'end note');
  if (g.chance(0.1)) lines.push(`${g.pick(classes)} : +extra : int`);
  lines.push('@enduml');
  return finish(st, lines);
}

const OTHERS = [
  '@startmindmap\n* Root\n** Child 1\n** Child 2\n*** Leaf\n@endmindmap\n',
  "@startgantt\n[Task 1] lasts 5 days\n[Task 2] starts at [Task 1]'s end and lasts 3 days\n@endgantt\n",
  '@startwbs\n* Projekt\n** Phase 1\n** Phase 2\n@endwbs\n',
  '@startjson\n{"a": 1, "b": [1,2,3]}\n@endjson\n',
  '@startyaml\nname: x\nlist:\n  - a\n  - b\n@endyaml\n',
  '@startuml\nstart\n:Aktion 1;\nif (Bedingung?) then (ja)\n  :A;\nelse (nein)\n  :B;\nendif\nstop\n@enduml\n',
  '@startuml\n[*] --> Idle\nIdle --> Running : start\nRunning --> [*]\nstate Running {\n  [*] --> Sub\n}\n@enduml\n',
  '@startuml\nactor User\nusecase "Login" as UC1\nUser --> UC1\n@enduml\n',
  '@startuml\ncomponent API\ncomponent DB\nAPI --> DB\n@enduml\n',
  '@startuml\nnode Server {\n  artifact app.jar\n}\n@enduml\n',
  '@startsalt\n{ Login | "user" }\n@endsalt\n',
  '@startditaa\n+---+\n| A |\n+---+\n@endditaa\n',
  '@startuml\n!include <C4/C4_Container>\nPerson(user, "User")\nSystem(sys, "System")\nRel(user, sys, "uses")\n@enduml\n',
  '@startuml\nobject Obj1 {\n  x = 1\n}\n@enduml\n',
  '@startuml\nentity User {\n  *id : int\n}\n@enduml\n',
  '@startuml\nclock clk with period 10\nconcise "Sig" as S\n@0\nS is low\n@enduml\n',
  '@startuml\ntimeline x\n@enduml\n',
  '@startchen\nentity A\n@endchen\n',
  '@startuml\nlabel x\n@enduml\n',
  '@startuml\n(*) --> "step"\n"step" --> (*)\n@enduml\n',
];

function genEdge(i) {
  switch (i % 20) {
    case 0:
      return '@startuml\nAlice -> Bob : 1\n@enduml\n\n@startuml\nclass A\nclass B\nA --> B\n@enduml\n\n@startuml\nBob -> Alice\n@enduml\n';
    case 1:
      return '@startuml\nAlice -> Bob : fehlendes Ende\n';
    case 2:
      return '@startuml\nalt x\nAlice -> Bob\n@enduml\n';
    case 3:
      return '@startuml\nAlice -> Bob\nend\n@enduml\n';
    case 4:
      return '@startuml\nclass A {\n  +x\n@enduml\n';
    case 5:
      return "@startuml\r\nAlice -> Bob : crlf\r\n\r\n' kommentar\r\n@enduml";
    case 6:
      return '\uFEFF@startuml\nAlice -> Bob : bom\n@enduml\n';
    case 7:
      return '@startuml\n\tAlice\t->\tBob\t:\ttabs\n\t@enduml\n';
    case 8:
      return 'Text vor dem Diagramm\n@startuml\nAlice -> Bob\n@enduml\nText nach dem Diagramm\n';
    case 9:
      return "@startuml\n/' Blockkommentar\n  Alice -> Bob : auskommentiert\n'/\nBob -> Alice : sichtbar\n@enduml\n";
    case 10:
      return '@startuml\n' + 'Alice -> Bob : ' + 'sehr lang '.repeat(500) + '\n@enduml\n';
    case 11:
      return '@startuml\n!procedure foo()\n  Alice -> Bob\n!endprocedure\n!function $f()\n!return 1\n!endfunction\nfoo()\n@enduml\n';
    case 12:
      return '@startuml\n!if %true()\nAlice -> Bob\n!else\nBob -> Alice\n!endif\n@enduml\n';
    case 13:
      return '@startuml\nparticipant "Ünïcödé Nåme" as U\nU -> U : Selbstaufruf ✓\n@enduml\n';
    case 14:
      return '@startuml\n\n\n\nAlice -> Bob\n\n\n@enduml\n\n\n';
    case 15:
      return '@startuml\nlegend right\n  Legende\nendlegend\ntitle\n  Mehrzeiliger\n  Titel\nend title\nAlice -> Bob\n@enduml\n';
    case 16:
      return '@startuml\nAlice -> Bob : a\n@enduml\n@startuml\n@enduml\n';
    case 17:
      return '@startuml\nBob ->] : out\n[-> Bob : in\n[<- Bob : in2\n@enduml\n';
    case 18:
      return '@startuml\nbox "Intern" #LightBlue\n  participant A\n  participant B\nend box\nA -> B\n@enduml\n';
    default:
      return '@startuml\nclass "Long Name" as L <<S>> {\n}\nL --> L : self\n@enduml\n';
  }
}

let n = 0;
const write = (dir, name, text) => {
  fs.writeFileSync(path.join(out, dir, name), text);
  n++;
};
for (let i = 0; i < 120; i++) write('sequence', `seq-${String(i).padStart(3, '0')}.puml`, genSequence(1000 + i));
for (let i = 0; i < 120; i++) write('class', `class-${String(i).padStart(3, '0')}.puml`, genClass(5000 + i));
OTHERS.forEach((t, i) => write('other', `other-${String(i).padStart(3, '0')}.puml`, t));
for (let i = 0; i < 40; i++) write('edge', `edge-${String(i).padStart(3, '0')}.puml`, genEdge(i));
console.log(n, 'Korpusdateien geschrieben');
