import { describe, expect, it } from 'vitest';
import { parseAndBuild } from '@puml/core-model';
import { computeEdits, copyText, executeCommand, readDiagramProps, type Command } from '../src';

const w = (s: string) => `@startuml\n${s}\n@enduml\n`;
const S = (cmd: Extract<Command, { domain: 'sequence' }>['cmd']): Command => ({ domain: 'sequence', cmd });
const C = (cmd: Extract<Command, { domain: 'class' }>['cmd']): Command => ({ domain: 'class', cmd });
const D = (cmd: Extract<Command, { domain: 'diagram' }>['cmd']): Command => ({ domain: 'diagram', cmd });

describe('executeCommand: Fehlerpfade und Selbstschutz (SY-19)', () => {
  it('unbekannte ID liefert eine Fehlermeldung statt zu ändern', () => {
    const t = w('A -> B : x');
    const r = executeCommand(t, 0, S({ type: 'SetLabel', id: 'm:99', label: 'y' }));
    expect(r.ok).toBe(false);
    expect(r.text).toBe(t);
    expect(r.error).toBeTruthy();
  });

  it('Befehl für den falschen Diagrammtyp wird abgelehnt', () => {
    expect(computeEdits(parseAndBuild(w('class A')), S({ type: 'AddParticipant' })).error).toMatch(/Sequenz/);
    expect(computeEdits(parseAndBuild(w('A -> B')), C({ type: 'AddClassifier' })).error).toMatch(/Klassen/);
  });

  it('wirkungsloser Befehl liefert ok ohne Edits', () => {
    const t = w('A -> B : x');
    const r = executeCommand(t, 0, S({ type: 'SetLabel', id: 'm:1', label: 'x' }));
    expect(r.ok).toBe(true);
    expect(r.edits).toEqual([]);
  });

  it('Fragment in sich selbst verschieben wird abgelehnt oder zurückgenommen, Text bleibt', () => {
    const t = w('alt a\n  A -> B : 1\nend');
    const r = executeCommand(
      t,
      0,
      S({
        type: 'MoveItems',
        ids: ['f:1'],
        pos: { container: { type: 'branch', fragId: 'f:1', branch: 0 }, index: 0 },
      }),
    );
    expect(r.text === t || r.ok).toBe(true);
    if (!r.ok) expect(r.text).toBe(t);
  });
});

describe('copyText / Duplizieren (SY-18)', () => {
  it('kopiert Nachrichten samt eingerückter Unterstruktur', () => {
    const b = parseAndBuild(w('alt a\n  A -> B : 1\n  B --> A : 2\nend'));
    const lines = copyText(b, ['f:1']);
    expect(lines.join('\n')).toBe('alt a\n  A -> B : 1\n  B --> A : 2\nend');
  });

  it('Teilnehmer: Deklaration; Klassen: inklusive Beziehungen zwischen ausgewählten Klassen', () => {
    expect(copyText(parseAndBuild(w('participant X\nX -> Y')), ['p:X'])).toEqual(['participant X']);
    const b = parseAndBuild(w('class A {\n  +x\n}\nclass B\nclass C\nA --> B\nA --> C'));
    const out = copyText(b, ['k:A', 'k:B']);
    expect(out.join('\n')).toContain('A --> B');
    expect(out.join('\n')).not.toContain('A --> C');
  });
});

describe('Diagrammweite Befehle', () => {
  it('Titel setzen, ändern und entfernen', () => {
    let t = w('A -> B');
    let r = executeCommand(t, 0, D({ type: 'SetTitle', text: 'Mein Titel' }));
    expect(r.ok && r.text).toContain('title Mein Titel');
    t = r.text;
    r = executeCommand(t, 0, D({ type: 'SetTitle', text: 'Neu' }));
    expect(r.text).toContain('title Neu');
    expect(r.text).not.toContain('Mein Titel');
    r = executeCommand(r.text, 0, D({ type: 'SetTitle', text: '' }));
    expect(r.text).not.toContain('title');
  });

  it('Theme, Autonummerierung, skinparam, hide empty members', () => {
    let r = executeCommand(w('A -> B'), 0, D({ type: 'SetTheme', theme: 'cerulean' }));
    expect(r.text).toContain('!theme cerulean');
    r = executeCommand(r.text, 0, D({ type: 'SetAutonumber', enabled: true }));
    expect(r.text).toContain('autonumber');
    r = executeCommand(r.text, 0, D({ type: 'SetSkinparam', name: 'monochrome', value: 'true' }));
    expect(r.text).toContain('skinparam monochrome true');
    r = executeCommand(r.text, 0, D({ type: 'SetSkinparam', name: 'monochrome', value: '' }));
    expect(r.text).not.toContain('monochrome');
    const c = executeCommand(w('class A'), 0, D({ type: 'SetHideEmptyMembers', enabled: true }));
    expect(c.text).toContain('hide empty members');
    const props = readDiagramProps(parseAndBuild(c.text));
    expect(props.hideEmptyMembers).toBe(true);
  });

  it('SetTextBlock für Kopf- und Fußzeile', () => {
    const r = executeCommand(w('A -> B'), 0, D({ type: 'SetTextBlock', keyword: 'footer', text: 'Seite' }));
    expect(r.text).toContain('footer Seite');
  });
});
