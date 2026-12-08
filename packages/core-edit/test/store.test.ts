import { describe, expect, it } from 'vitest';
import { DocumentStore, applyEdits, diffEdit, invertEdits, mapOffset, type ChangeEvent } from '../src';

describe('DocumentStore (SY-60…SY-62)', () => {
  it('Undo/Redo stellt Text exakt wieder her und meldet die Quelle', () => {
    const s = new DocumentStore('abc');
    const ev: ChangeEvent[] = [];
    s.subscribe((e) => ev.push(e));
    expect(s.transact([{ from: 1, to: 2, insert: 'XYZ' }], { source: 'graphic' })).toBe(true);
    expect(s.getText()).toBe('aXYZc');
    expect(s.canUndo).toBe(true);
    expect(s.undo()).toBe(true);
    expect(s.getText()).toBe('abc');
    expect(s.canRedo).toBe(true);
    expect(s.redo()).toBe(true);
    expect(s.getText()).toBe('aXYZc');
    expect(ev.map((e) => e.source)).toEqual(['graphic', 'undo', 'redo']);
    expect(s.undo() && s.undo()).toBe(false);
  });

  it('leere oder wirkungslose Transaktionen werden nicht gebucht', () => {
    const s = new DocumentStore('abc');
    expect(s.transact([])).toBe(false);
    expect(s.transact([{ from: 0, to: 1, insert: 'a' }])).toBe(false);
    expect(s.canUndo).toBe(false);
  });

  it('Tippen wird innerhalb des Zeitfensters zu einem Undo-Schritt zusammengefasst', () => {
    const s = new DocumentStore('');
    let t = 1000;
    s.now = () => t;
    for (const ch of 'hallo') {
      s.transact([{ from: s.getText().length, to: s.getText().length, insert: ch }], {
        source: 'user',
        groupKey: 'typing',
      });
      t += 100;
    }
    expect(s.undoDepth).toBe(1);
    t += 5000;
    s.transact([{ from: 5, to: 5, insert: '!' }], { source: 'user', groupKey: 'typing' });
    expect(s.undoDepth).toBe(2);
    s.undo();
    expect(s.getText()).toBe('hallo');
    s.undo();
    expect(s.getText()).toBe('');
  });

  it('Grafikänderung unterbricht das Zusammenfassen; neue Änderung löscht Redo', () => {
    const s = new DocumentStore('a');
    s.transact([{ from: 1, to: 1, insert: 'b' }], { source: 'user', groupKey: 'typing' });
    s.transact([{ from: 2, to: 2, insert: 'c' }], { source: 'graphic' });
    expect(s.undoDepth).toBe(2);
    s.undo();
    expect(s.canRedo).toBe(true);
    s.transact([{ from: 2, to: 2, insert: 'd' }], { source: 'graphic' });
    expect(s.canRedo).toBe(false);
  });

  it('Historie ist auf mindestens 200 Schritte begrenzt und verwirft die ältesten', () => {
    const s = new DocumentStore('', 5);
    expect(s.limit).toBe(200);
    for (let i = 0; i < 230; i++)
      s.transact([{ from: s.getText().length, to: s.getText().length, insert: 'x' }], { source: 'graphic' });
    expect(s.undoDepth).toBe(200);
  });

  it('load setzt die Historie zurück; dirty/markClean', () => {
    const s = new DocumentStore('a');
    s.transact([{ from: 1, to: 1, insert: 'b' }]);
    expect(s.dirty).toBe(true);
    s.markClean();
    expect(s.dirty).toBe(false);
    s.load('neu');
    expect(s.canUndo).toBe(false);
    expect(s.getText()).toBe('neu');
  });

  it('Auswahl wird bei Undo/Redo mitgeliefert (SY-61)', () => {
    const s = new DocumentStore('a');
    let sel: string[] | undefined;
    s.subscribe((e) => (sel = e.selection));
    s.transact([{ from: 1, to: 1, insert: 'b' }], { selectionBefore: ['m:1'], selectionAfter: ['m:2'] });
    s.undo();
    expect(sel).toEqual(['m:1']);
    s.redo();
    expect(sel).toEqual(['m:2']);
  });
});

describe('Edit-Hilfsfunktionen', () => {
  it('invertEdits ist die Umkehrung (mehrere Edits)', () => {
    const old = 'eins\nzwei\ndrei\n';
    const edits = [
      { from: 0, to: 4, insert: '1' },
      { from: 10, to: 14, insert: 'III' },
    ];
    const next = applyEdits(old, edits);
    expect(applyEdits(next, invertEdits(old, edits))).toBe(old);
  });

  it('diffEdit bildet einen minimalen Edit; gleiche Texte ergeben null', () => {
    expect(diffEdit('abc', 'abc')).toBeNull();
    const e = diffEdit('hello world', 'hello brave world')!;
    expect(applyEdits('hello world', [e])).toBe('hello brave world');
    expect(e.insert.length).toBeLessThanOrEqual(6);
  });

  it('mapOffset verschiebt Positionen hinter einem Edit', () => {
    expect(mapOffset([{ from: 2, to: 2, insert: 'xx' }], 5)).toBe(7);
    expect(mapOffset([{ from: 2, to: 2, insert: 'xx' }], 1)).toBe(1);
  });
});
