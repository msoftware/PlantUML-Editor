import { describe, expect, it } from 'vitest';
import { parseDocument, printDocument } from '../src';

const body = (src: string) => parseDocument(`@startuml\n${src}\n@enduml\n`).diagrams[0];

describe('Sequenz-Parser', () => {
  it('SY-01: Round-Trip mit CRLF, BOM und Tabs', () => {
    const t = "﻿@startuml\r\n\tAlice -> Bob : hi\r\n\r\n' c\r\n@enduml";
    expect(printDocument(parseDocument(t))).toBe(t);
    expect(parseDocument(t).bom).toBe(true);
    expect(parseDocument(t).eol).toBe('\r\n');
  });

  it.each([
    ['Alice -> Bob : hi', 'Alice', 'Bob', '->'],
    ['Alice->Bob:hi', 'Alice', 'Bob', '->'],
    ['Alice ->> Bob', 'Alice', 'Bob', '->>'],
    ['Alice --> Bob : x', 'Alice', 'Bob', '-->'],
    ['Alice <-> Bob', 'Alice', 'Bob', '<->'],
    ['Alice -[#red]> Bob : c', 'Alice', 'Bob', '-[#red]>'],
    ['Alice ->x Bob', 'Alice', 'Bob', '->x'],
    ['Alice -\\ Bob', 'Alice', 'Bob', '-\\'],
    ['"Order Service" -> Bob', 'Order Service', 'Bob', '->'],
    ['Bob -> Bob : self', 'Bob', 'Bob', '->'],
    ['[-> Bob : in', '[', 'Bob', '->'],
    ['Bob ->] : out', 'Bob', ']', '->'],
  ])('Nachricht: %s', (src, from, to, arrow) => {
    const s = body(src).stmts[0];
    expect(s.kind).toBe('message');
    expect(s.from).toBe(from);
    expect(s.to).toBe(to);
    expect(s.arrow).toBe(arrow);
  });

  it('Aktivierungs-Kurzform und Label', () => {
    const s = body('A -> B ++ : call').stmts[0];
    expect(s.activation).toBe('++');
    expect(s.label).toBe('call');
  });

  it('Teilnehmer mit Alias/Stereotyp/Farbe/order', () => {
    const s = body('participant "Order Service" as OS <<svc>> #red order 10').stmts[0];
    expect(s).toMatchObject({
      kind: 'participant',
      id: 'OS',
      display: 'Order Service',
      stereotype: 'svc',
      color: '#red',
      order: 10,
    });
    expect(body('actor Bob as "Robert"').stmts[0]).toMatchObject({ id: 'Bob', display: 'Robert' });
  });

  it('Fragmente, else, end, Notizen, Trenner', () => {
    const d = body(
      'alt ok\nA -> B\nelse fail\nA -> C\nend\nnote over A, B : n\nnote left of A\n l1\n l2\nend note\n== Sec ==\n...\n|||\nref over A, B : x',
    );
    expect(d.stmts.map((s) => s.kind)).toEqual([
      'fragment-start',
      'message',
      'else',
      'message',
      'end',
      'note',
      'note',
      'divider',
      'delay',
      'space',
      'ref',
    ]);
    expect(d.stmts[6]).toMatchObject({ multiline: true, firstLine: 7, lastLine: 10 });
  });

  it('SY-03: Präprozessor, Makros und Unbekanntes bleiben opak/unbekannt', () => {
    const d = body(
      '!define X 1\n!procedure foo()\n  A -> B\n!endprocedure\n!include <C4/C4_Container>\n%call_user_func("x")',
    );
    expect(d.stmts.map((s) => s.kind)).toEqual(['opaque', 'opaque', 'opaque', 'unknown']);
    expect(d.stmts[1]).toMatchObject({ firstLine: 2, lastLine: 4 });
  });

  it('Block- und Zeilenkommentare', () => {
    const d = body("/' a\nb '/\n' x\nA -> B");
    expect(d.stmts.map((s) => s.kind)).toEqual(['comment', 'comment', 'message']);
    expect(d.stmts[0].lastLine).toBe(2);
  });

  it('mehrere Diagramme pro Datei und fehlendes @enduml', () => {
    const doc = parseDocument('@startuml\nA -> B\n@enduml\n\n@startuml\nclass X\n');
    expect(doc.diagrams).toHaveLength(2);
    expect(doc.diagrams[1].endLine).toBe(-1);
    expect(doc.diagrams[1].type).toBe('class');
  });
});

describe('Klassen-Parser', () => {
  it('Klassifizierer mit Rumpf', () => {
    const d = body('abstract class A<T> <<E>> #red {\n  +x : int\n  --\n  +m()\n}\nclass B\ninterface "Long" as L');
    expect(d.type).toBe('class');
    const [a, b, l] = d.stmts;
    expect(a).toMatchObject({
      kind: 'classifier',
      keyword: 'abstract class',
      id: 'A',
      generics: '<T>',
      stereotype: 'E',
      color: '#red',
      firstLine: 1,
      lastLine: 5,
    });
    expect((a.members as { kind: string }[]).map((m) => m.kind)).toEqual(['attribute', 'separator', 'method']);
    expect(b).toMatchObject({ id: 'B' });
    expect(b.bodyOpenLine).toBe(-1);
    expect(l).toMatchObject({ id: 'L', display: 'Long' });
  });

  it.each([
    ['A <|-- B', 'A', 'B', '<|', '--'],
    ['A *-- B : has', 'A', 'B', '*', '--'],
    ['A "1" -- "*" B', 'A', 'B', undefined, '--'],
    ['A ..> B', 'A', 'B', undefined, '..'],
    ['A -up-> B', 'A', 'B', undefined, '-up-'],
    ['A -[hidden]- B', 'A', 'B', undefined, '-[hidden]-'],
    ['A-->B', 'A', 'B', undefined, '--'],
    ['A ..|> B', 'A', 'B', undefined, '..'],
  ])('Beziehung: %s', (src, from, to, left, line) => {
    const s = body(`class A\nclass B\n${src}`).stmts[2];
    expect(s.kind).toBe('relation');
    expect(s).toMatchObject({ from, to, left, lineText: line });
  });

  it('Container verschachtelt, Notizen, Mitgliedszeile', () => {
    const d = body(
      'package p {\n  package q {\n    class A\n  }\n}\nA : +x\nnote right of A : hi\nnote as N\n a\nend note',
    );
    expect(d.stmts.map((s) => s.kind)).toEqual([
      'container-start',
      'container-start',
      'classifier',
      'container-end',
      'container-end',
      'member-line',
      'note',
      'note',
    ]);
  });

  it('Typerkennung: entity mit Rumpf ohne Beziehungen bleibt Klassendiagramm (Regression Property-Test)', () => {
    expect(body('entity "Zwei Wörter" as Item25 <<Entity>> {\n  +setName(name : String)\n}').type).toBe('class');
    expect(body('entity Foo').type).toBe('sequence');
  });

  it('Rumpf nicht geschlossen -> Fehlerknoten, kein Absturz', () => {
    const d = body('class A {\n  +x');
    expect(d.stmts[0].error).toBeTruthy();
  });
});
