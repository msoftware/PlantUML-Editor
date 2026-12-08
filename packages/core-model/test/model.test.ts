import { describe, expect, it } from 'vitest';
import { parseAndBuild, type ClassModel, type SequenceModel } from '../src';

describe('Sequenz-Modell', () => {
  const src = `@startuml
participant "Order Service" as OS order 50
Alice -> Bob : hi
alt ok
  Bob -> OS : x
else fail
  Bob --> Alice : no
end
note over Alice : n
@enduml`;
  const { model, errors } = parseAndBuild(src);
  const m = model as SequenceModel;
  it('Teilnehmer: implizite und deklarierte, order beachtet', () => {
    expect(errors).toEqual([]);
    expect(m.participants.map((p) => p.name)).toEqual(['Alice', 'Bob', 'OS']);
    expect(m.participants.find((p) => p.name === 'OS')!.declared).toBe(true);
    expect(m.participants[0].declared).toBe(false);
  });
  it('Fragment-Baum mit Zweigen', () => {
    const frag = m.root.items.find((i) => i.kind === 'fragment')!;
    expect(frag.kind === 'fragment' && frag.branches.map((b) => b.keyword)).toEqual(['alt', 'else']);
    expect(frag.kind === 'fragment' && frag.endLine).toBe(7);
  });
  it('unbalancierte Blöcke werden gemeldet', () => {
    expect(parseAndBuild('@startuml\nalt x\nA -> B\n@enduml').errors.length).toBeGreaterThan(0);
    expect(parseAndBuild('@startuml\nA -> B\nend\n@enduml').errors.length).toBeGreaterThan(0);
  });
});

describe('Klassen-Modell', () => {
  const src = `@startuml
package p {
  class A {
    +x
  }
}
class B
A --> B
A --> Implicit
@enduml`;
  const m = parseAndBuild(src).model as ClassModel;
  it('qualifizierte Namen und Container', () => {
    expect(m.classifiers.map((c) => c.qualified)).toEqual(['p.A', 'B', 'Implicit']);
    expect(m.classifiers[2].declared).toBe(false);
    expect(m.classifiers[0].members).toHaveLength(1);
  });
  it('Beziehungen', () => {
    expect(m.relations).toHaveLength(2);
  });
});
