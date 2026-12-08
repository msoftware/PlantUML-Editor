import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { executeCommand, type Command } from '../src';

const dir = path.join(__dirname, 'cases');
const names = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.cmd.json'))
  .map((f) => f.replace('.cmd.json', ''));

/** Anzahl geänderter Zeilen (Einfügungen + Löschungen) über einen einfachen Zeilenvergleich. */
function changedLines(a: string, b: string): number {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  const m = x.length;
  const n = y.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const lcs = dp[0][0];
  return Math.max(m - lcs, n - lcs);
}

describe('Edit-Snapshot- und Minimal-Diff-Tests', () => {
  it('Fallbestand ist vorhanden', () => expect(names.length).toBeGreaterThan(50));
  for (const name of names) {
    const { req, maxChangedLines, command } = JSON.parse(
      fs.readFileSync(path.join(dir, `${name}.cmd.json`), 'utf8'),
    ) as {
      req: string;
      maxChangedLines: number;
      command: Command;
    };
    const before = fs.readFileSync(path.join(dir, `${name}.before.puml`), 'utf8');
    const after = fs.readFileSync(path.join(dir, `${name}.after.puml`), 'utf8');
    it(`${req}: ${name}`, () => {
      const r = executeCommand(before, 0, command);
      expect(r.error, r.error).toBeUndefined();
      expect(r.text).toBe(after);
      // Minimal-Diff: Anzahl geänderter Zeilen ≤ Obergrenze; unbetroffene Zeilen identisch (durch Gleichheit mit `after` gegeben)
      expect(changedLines(before, r.text)).toBeLessThanOrEqual(maxChangedLines + (maxChangedLines > 0 ? 0 : 0));
    });
  }
});
