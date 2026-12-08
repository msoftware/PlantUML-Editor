import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildModel } from '@puml/core-model';
import { parseDocument, printDocument } from '@puml/core-parser';

const root = path.resolve(__dirname, '../corpus');
const files: { rel: string; text: string }[] = [];
for (const dir of fs.readdirSync(root)) {
  for (const f of fs.readdirSync(path.join(root, dir))) {
    files.push({ rel: `${dir}/${f}`, text: fs.readFileSync(path.join(root, dir, f), 'utf8') });
  }
}

describe('Testkorpus (10.2)', () => {
  it('enthält mindestens 300 Dateien, je ≥ 100 Sequenz- und Klassendiagramme', () => {
    expect(files.length).toBeGreaterThanOrEqual(300);
    expect(files.filter((f) => f.rel.startsWith('sequence/')).length).toBeGreaterThanOrEqual(100);
    expect(files.filter((f) => f.rel.startsWith('class/')).length).toBeGreaterThanOrEqual(100);
  });

  it('SY-01: Round-Trip print(parse(text)) === text für 100 % des Korpus', () => {
    const bad = files.filter((f) => printDocument(parseDocument(f.text)) !== f.text).map((f) => f.rel);
    expect(bad).toEqual([]);
  });

  it('SY-02: Parser/Modell stürzen bei keiner Datei ab', () => {
    for (const f of files) {
      const doc = parseDocument(f.text);
      for (let i = 0; i < doc.diagrams.length; i++) buildModel(doc, i);
    }
  });

  it('Sequenz- und Klassenkorpus werden als solche erkannt', () => {
    const wrong: string[] = [];
    for (const f of files) {
      const want = f.rel.startsWith('sequence/') ? 'sequence' : f.rel.startsWith('class/') ? 'class' : undefined;
      if (!want) continue;
      if (parseDocument(f.text).diagrams[0]?.type !== want) wrong.push(f.rel);
    }
    expect(wrong).toEqual([]);
  });

  it('Sequenz- und Klassenkorpus enthalten keine unbekannten Anweisungen außer Makroaufrufen', () => {
    const offenders: string[] = [];
    for (const f of files) {
      if (!f.rel.startsWith('sequence/') && !f.rel.startsWith('class/')) continue;
      const doc = parseDocument(f.text);
      for (const s of doc.diagrams[0].stmts) {
        if (s.kind === 'unknown' && !doc.lines[s.firstLine].text.trim().startsWith('%')) {
          offenders.push(`${f.rel}:${s.firstLine + 1}: ${doc.lines[s.firstLine].text.slice(0, 60)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('NF-01/NF-02: Parsen + Modellaufbau ist schnell genug', () => {
    const lines: string[] = ['@startuml', 'participant A', 'participant B'];
    for (let i = 0; i < 2000; i++) lines.push(i % 7 === 0 ? `note right of A : n${i}` : `A -> B : m${i}`);
    lines.push('@enduml');
    const big = lines.join('\n');
    const small = lines.slice(0, 502).concat('@enduml').join('\n');
    const time = (t: string) => {
      const t0 = performance.now();
      buildModel(parseDocument(t));
      return performance.now() - t0;
    };
    time(big); // Aufwärmen
    expect(time(small)).toBeLessThan(25);
    expect(time(big)).toBeLessThan(150);
  });
});
